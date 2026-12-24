/**
 * Offline wire-contract conformance tests for the MindGraph TS SDK.
 *
 * These run with NO network: the global `fetch` is stubbed to capture the
 * request the SDK builds, then the captured request is diffed against the
 * canonical contract fixture (test/contract.fixture.ts), which is derived from
 * CLAUDE.md's "Cognitive Endpoint Actions" table + field-name conventions.
 *
 * Purpose: make SDK<->server contract drift (R4-class) visible in CI without
 * hitting prod. Pure test code — does NOT change any SDK behavior.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { MindGraph } from "./client.js";
import { canRetryRequest } from "./retry.js";
import type { Job, OntologyProposal, OntologySchemaDetail } from "./index.js";
import {
  CONTRACT,
  RETRIEVE_ACTIONS,
  ENDPOINT_ACTIONS,
  ACTIONLESS_ENDPOINTS,
  KNOWN_DIVERGENCES,
  type ContractEntry,
} from "./contract.fixture.js";

const BASE = "https://offline.invalid"; // never resolved — fetch is stubbed.

/** A single captured outbound request. */
interface CapturedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

let captured: CapturedRequest[] = [];

/**
 * Install a fetch stub that records every request and returns a benign empty
 * JSON object (200). The SDK methods we test only build & send a request; the
 * response shape is irrelevant to a wire-contract assertion.
 */
function installFetchStub(responseBody: unknown = {}): void {
  const stub = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = typeof input === "string" ? input : String(input);
    let body: unknown;
    if (init?.body != null) {
      try {
        body = JSON.parse(init.body as string);
      } catch {
        body = init.body;
      }
    }
    captured.push({
      url,
      method: init?.method ?? "GET",
      headers: (init?.headers as Record<string, string>) ?? {},
      body,
    });
    return new Response(JSON.stringify(responseBody), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", stub);
}

function newClient(): MindGraph {
  return new MindGraph({ baseUrl: BASE, apiKey: "mg_test_offline" });
}

beforeEach(() => {
  captured = [];
});

test("batch sends the weight, confidence and props of a link", async () => {
  installFetchStub({ nodes_added: 0, edges_added: 1, node_uids: [], errors: [] });
  const edge = { from_uid: "a", to_uid: "b", edge_type: "SUPPORTS", weight: 0.9, confidence: 0.8, props: { strength: 0.7 } };
  await newClient().batch({ edges: [edge] });
  expect(captured[0].url).toBe(`${BASE}/batch`);
  expect(captured[0].body).toEqual({ edges: [edge] });
});

test("job status preserves terminal metadata, partial results and legacy responses without replay", async () => {
  const job: Job = {
    id: "job-1", title: "test run", status: "failed", created_at: 1,
    progress: { total_chunks: 3, processed_chunks: 1, nodes_created: 0, edges_created: 0 },
    result: null, error: "Query exceeded its memory budget",
    error_details: { code: "query_memory_budget_exceeded", message: "Query exceeded its memory budget", status: 422, retriable: false },
  };
  installFetchStub(job);
  const client = newClient();
  expect(await client.getJob(job.id)).toEqual(job);
  delete job.error_details;
  job.status = "completed_with_errors";
  job.result = { errors: ["legacy warning"] };
  installFetchStub(job);
  expect(await client.getJob(job.id)).toEqual(job);
  expect(captured.map(request => request.method)).toEqual(["GET", "GET"]);
});

describe("corpus project wire contract", () => {
  test("carries project_uid through ingestion, search, and context retrieval", async () => {
    installFetchStub([]);
    const mg = newClient();

    await mg.ingestDocument({ content: "source", project_uid: "project-1" });
    await mg.search("query", { project_uid: "project-1" });
    await mg.retrieveContext({ query: "query", project_uid: "project-1" });

    expect(captured.map((request) => request.body)).toEqual([
      { content: "source", project_uid: "project-1" },
      { query: "query", project_uid: "project-1" },
      { query: "query", project_uid: "project-1" },
    ]);
  });
});

describe("session ingest idempotency key", () => {
  test("forwards the key and returns the replayed transcript", async () => {
    installFetchStub({ job_id: "", document_uid: "doc-1", deduplicated: true });
    const mg = newClient();

    const reply = await mg.ingestSession({ content: "user: hello", session_uid: "s-1", idempotency_key: "batch-1" });
    await mg.ingestSession({ content: "user: hello" });

    expect(reply).toEqual({ job_id: "", document_uid: "doc-1", deduplicated: true });
    expect(captured.map((request) => [request.url, request.body])).toEqual([
      [`${BASE}/ingest/session`, { content: "user: hello", session_uid: "s-1", idempotency_key: "batch-1" }],
      [`${BASE}/ingest/session`, { content: "user: hello" }],
    ]);
  });
});

describe("skill distill wire contract", () => {
  test("sends caller-authored skill props and provenance unchanged", async () => {
    installFetchStub({ uid: "skill-1", status: "candidate" });
    const mg = newClient();

    await mg.distill({
      label: "Capture parser recovery",
      output_type: "skill",
      summary: "Reusable parser recovery procedure",
      session_uid: "session-1",
      summarizes_uids: ["project-1"],
      props: {
        name: "parser-recovery",
        description: "Recover a parser after malformed input.",
        content: "# Parser recovery\n\nNormalize input, then retry.",
        license: "MIT",
      },
    });

    expect(captured[0]).toMatchObject({
      method: "POST",
      body: {
        label: "Capture parser recovery",
        output_type: "skill",
        summary: "Reusable parser recovery procedure",
        session_uid: "session-1",
        summarizes_uids: ["project-1"],
        props: {
          name: "parser-recovery",
          description: "Recover a parser after malformed input.",
          content: "# Parser recovery\n\nNormalize input, then retry.",
          license: "MIT",
        },
      },
    });
    expect(new URL(captured[0].url).pathname).toBe("/memory/distill");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ontology review and audit routes", () => {
  test("supports the investment deal-flow schema template", async () => {
    installFetchStub({ schema_id: "schema-1", job_id: "job-1" });
    const mg = newClient();
    await mg.proposeOntologySchema({
      template_hint: "investment_dealflow",
      target_use_case: "Govern an external fund pipeline and its diligence evidence",
    });
    expect(captured[0]).toMatchObject({
      method: "POST",
      body: {
        template_hint: "investment_dealflow",
        target_use_case: "Govern an external fund pipeline and its diligence evidence",
      },
    });
  });

  test("exposes Series binding create, sync, and archive routes", async () => {
    installFetchStub({ sync_job_id: "job-1" });
    const mg = newClient();
    await mg.createOntologySeriesBinding("schema/1", {
      name: "Revenue",
      entity_type: "Company",
      temporality: "period",
      period_unit: "quarter",
      backing: {
        connection_ref: "connection-1",
        table: "facts.revenue",
        entity_key_column: "company_id",
        time_column: "period_end",
        value_column: "value",
      },
    });
    await mg.syncOntologySeriesBinding("binding/1", "full");
    await mg.archiveOntologySeriesBinding("schema/1", "binding/1");
    expect(captured.map((request) => [request.method, new URL(request.url).pathname])).toEqual([
      ["POST", "/v1/ontology/schemas/schema%2F1/series-bindings"],
      ["POST", "/v1/ontology/series-bindings/binding%2F1/sync"],
      ["DELETE", "/v1/ontology/schemas/schema%2F1/series-bindings/binding%2F1"],
    ]);
    expect(captured[1].body).toEqual({ mode: "full" });
  });

  test("supports run-scoped semantic proposal filtering", async () => {
    installFetchStub({ items: [], limit: 50, offset: 0 });
    const mg = newClient();
    await mg.listOntologyProposals({
      schema_id: "schema-1",
      proposal_type: "semantic_match_candidate",
      extract_job_id: "job-1",
    });
    const url = new URL(captured[0].url);
    expect(url.pathname).toBe("/v1/ontology/proposals");
    expect(url.searchParams.get("schema_id")).toBe("schema-1");
    expect(url.searchParams.get("proposal_type")).toBe("semantic_match_candidate");
    expect(url.searchParams.get("extract_job_id")).toBe("job-1");
  });

  test("retains proposal recovery details and partial UIDs without replaying writes", async () => {
    const proposal: OntologyProposal = {
      id: "proposal-1", org_id: "org-1", schema_id: "schema-1",
      proposal_type: "object_create", source_uids: [], source_scope_ids: [],
      changes_json: { adds: [], updates: [], removes: [] },
      review_status: "apply_failed", apply_attempt_count: 1,
      requires_manual_resolution: false, created_at: "2026-09-07T00:00:00Z",
      applied_job_id: "run-failed", applied_uid: "obj:partial-customer",
      applied_error: "Query exceeded its memory budget",
      applied_error_details: {
        code: "query_memory_budget_exceeded", message: "Query exceeded its memory budget",
        status: 422, retriable: false,
      },
    };
    installFetchStub({ items: [proposal], limit: 50, offset: 0 });
    const result = await newClient().listOntologyProposals({ schema_id: "schema-1" });
    expect(result.items[0].applied_uid).toBe(proposal.applied_uid);
    expect(result.items[0].applied_error_details).toEqual(proposal.applied_error_details);
    expect(captured.map(request => request.method)).toEqual(["GET"]);
  });

  test("reads durable schema proposal failures and tolerates older rows without replay", async () => {
    const schema: OntologySchemaDetail = {
      id: "schema/1", org_id: "org-1", name: "partial draft", status: "archived",
      version: 1, propose_status: "failed", propose_error: "Query admission is busy",
      propose_error_details: {
        code: "query_admission_busy", message: "Query admission is busy", status: 503, retriable: false,
      },
      created_at: "2026-09-07T00:00:00Z", updated_at: "2026-09-07T00:00:00Z",
      object_types: [], relation_types: [], series_bindings: [],
    };
    installFetchStub(schema);
    const mg = newClient();
    expect((await mg.getOntologySchema("schema/1")).propose_error_details).toEqual(schema.propose_error_details);
    delete schema.propose_error_details;
    installFetchStub(schema);
    expect((await mg.getOntologySchema("schema/1")).propose_error_details).toBeUndefined();
    expect(captured.map(request => request.method)).toEqual(["GET", "GET"]);
    expect(new URL(captured[0].url).pathname).toBe("/v1/ontology/schemas/schema%2F1");
  });

  test("exposes explicit semantic analysis and read-only duplicate audit", async () => {
    installFetchStub({ created: 0 });
    const mg = newClient();
    await mg.analyzeOntologySemanticGuidance("schema-1");
    await mg.auditOntologyDuplicates("schema-1");
    expect(captured.map((request) => [request.method, new URL(request.url).pathname])).toEqual([
      ["POST", "/v1/ontology/schemas/schema-1/semantic-guidance/analyze"],
      ["POST", "/v1/ontology/schemas/schema-1/duplicates/audit"],
    ]);
  });
});

describe("graph-aware ontology retrieval wire contract", () => {
  test("creates and optimistically updates authored domain objects", async () => {
    installFetchStub({ uid: "lead-1", proposal_id: "proposal-1", version: 3 });
    const mg = newClient();
    await mg.createDomainObject({
      schema_id: "schema-a",
      object_type: "InvestmentLead",
      canonical_name: "Acme — Series A",
      fields: { deal_id: "deal-1", stage: "screening" },
    });
    await mg.updateDomainObject("lead/1", {
      fields: { stage: "diligence", team_score: 8 },
      unset_fields: ["risk_score"],
      expected_version: 2,
      reason: "Partner meeting completed",
    });

    expect(captured[0]).toMatchObject({
      method: "POST",
      body: {
        schema_id: "schema-a",
        object_type: "InvestmentLead",
        canonical_name: "Acme — Series A",
        fields: { deal_id: "deal-1", stage: "screening" },
      },
    });
    expect(new URL(captured[0].url).pathname).toBe("/v1/ontology/objects");
    expect(captured[1]).toMatchObject({
      method: "PATCH",
      body: {
        fields: { stage: "diligence", team_score: 8 },
        unset_fields: ["risk_score"],
        expected_version: 2,
        reason: "Partner meeting completed",
      },
    });
    expect(new URL(captured[1].url).pathname).toBe("/v1/ontology/objects/lead%2F1");
  });

  test("carries project scope through the legacy ontology query", async () => {
    installFetchStub({
      objects: [],
      relations: [],
      cognitive_context: {},
      external_refs: [],
      graph: { nodes: [], edges: [] },
      provenance: [],
      confidence: { overall: 0 },
      returned_count: 0,
      has_more: false,
      seed_cap_hit: false,
    });
    const mg = newClient();
    await mg.queryOntology({
      query: "requirements",
      schema_id: "schema-a",
      project_uid: "project-a",
    });
    expect(captured[0].body).toMatchObject({ project_uid: "project-a" });
  });

  test("sends the closed structured query representation unchanged", async () => {
    installFetchStub({ rows: [], total_count: 0, total_count_exact: true });
    const mg = newClient();
    const request = {
      schema_id: "schema-a",
      select: "Requirement",
      anchor: { type: "Customer", uid: "customer-1" },
      path: [{ relation: "REQUESTED_BY", entry_role: "target" as const }],
      where: [{ field: "status", op: "eq" as const, value: "open" }],
      page: { limit: 100, offset: 0 },
    };
    await mg.queryDomainStructured(request);
    expect(captured[0].method).toBe("POST");
    expect(new URL(captured[0].url).pathname).toBe("/ontology/query/structured");
    expect(captured[0].body).toEqual(request);
  });

  test("sends deterministic weighted scorecard criteria unchanged", async () => {
    installFetchStub({ rows: [], aggregate: { ranking: [] }, total_count: 0 });
    const mg = newClient();
    const request = {
      schema_id: "schema-a",
      select: "InvestmentLead",
      aggregate: {
        op: "weighted_scorecard" as const,
        criteria: [
          { field: "team_score", weight: 2, direction: "higher_is_better" as const },
          { field: "risk_score", weight: 1, direction: "lower_is_better" as const },
        ],
        missing: "exclude_candidate" as const,
      },
    };
    await mg.queryDomainStructured(request);
    expect(captured[0].body).toEqual(request);
  });

  test("compiles related reads to a typed UID anchor and relation leg", async () => {
    installFetchStub({ rows: [], total_count: 0, total_count_exact: true });
    const mg = newClient();
    await mg.queryRelatedDomainObjects({
      schema_id: "schema-a",
      entry_type: "Customer",
      uid: "customer-1",
      relation: "REQUESTED_BY",
      entry_role: "target",
      far_type: "Requirement",
      where: [{ field: "status", op: "eq", value: "open" }],
      include_provenance: true,
      limit: 50,
      offset: 5,
    });
    expect(captured[0].body).toEqual({
      schema_id: "schema-a",
      select: "Requirement",
      anchor: { type: "Customer", uid: "customer-1" },
      path: [{ relation: "REQUESTED_BY", entry_role: "target" }],
      where: [{ field: "status", op: "eq", value: "open" }],
      include: { provenance: true },
      page: { limit: 50, offset: 5 },
    });
  });

  test("binds discovery and point reads to schema and object type", async () => {
    installFetchStub({
      items: [],
      returned_count: 0,
      has_more: false,
      seed_cap_hit: false,
      truncation_reasons: [],
      total_count: null,
      total_count_exact: false,
    });
    const mg = newClient();
    await mg.searchDomainObjects("dispatch", {
      schema_id: "schema-a",
      object_types: ["Requirement"],
      filters: [{ field: "status", op: "eq", value: "open" }],
      limit: 10,
    });
    await mg.getDomainObject("requirement-1", {
      schema_id: "schema-a",
      object_type: "Requirement",
    });
    await mg.getDomainObjectContext("requirement-1", 2, {
      schema_id: "schema-a",
      object_type: "Requirement",
    });

    expect(captured[0].body).toEqual({
      query: "dispatch",
      schema_id: "schema-a",
      object_types: ["Requirement"],
      filters: [{ field: "status", op: "eq", value: "open" }],
      limit: 10,
    });
    const point = new URL(captured[1].url);
    expect(point.pathname).toBe("/ontology/object/requirement-1");
    expect(point.searchParams.get("schema_id")).toBe("schema-a");
    expect(point.searchParams.get("object_type")).toBe("Requirement");
    const context = new URL(captured[2].url);
    expect(context.pathname).toBe("/ontology/object/requirement-1/context");
    expect(context.searchParams.get("depth")).toBe("2");
    expect(context.searchParams.get("schema_id")).toBe("schema-a");
    expect(context.searchParams.get("object_type")).toBe("Requirement");
  });
});

// ---------------------------------------------------------------------------
// Sanity: the stub really intercepts and no real network is hit.
// ---------------------------------------------------------------------------
describe("timeoutMs deadline", () => {
  test("aborts a hung request and rejects with a non-retriable timeout error", async () => {
    vi.useFakeTimers();
    try {
      const stub = vi.fn((_input: unknown, init?: RequestInit) => {
        // Never resolves on its own; only the abort signal ends it.
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        });
      });
      vi.stubGlobal("fetch", stub);
      const mg = new MindGraph({ baseUrl: BASE, apiKey: "mg_test_offline", timeoutMs: 50 });
      const pending = mg.remember("slow");
      const settled = pending.catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(60);
      const error = (await settled) as { code?: string; status?: number; retriable?: boolean };
      expect(error).toBeInstanceOf(Error);
      expect(error.code).toBe("timeout");
      expect(error.status).toBe(0);
      expect(error.retriable).toBe(false);
      expect(stub).toHaveBeenCalledTimes(1);
      const init = stub.mock.calls[0][1] as RequestInit;
      expect(init.signal).toBeInstanceOf(AbortSignal);
    } finally {
      vi.useRealTimers();
    }
  });

  test("without timeoutMs no signal is attached (pre-0.16 behaviour preserved)", async () => {
    installFetchStub({ uid: "n1" });
    const mg = newClient();
    await mg.remember("fast");
    expect(captured).toHaveLength(1);
    const call = (globalThis.fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect((call[1] as RequestInit).signal).toBeUndefined();
  });

  test("rejects a non-positive timeoutMs at construction", () => {
    expect(() => new MindGraph({ baseUrl: BASE, timeoutMs: 0 })).toThrow(RangeError);
  });
});

describe("offline transport stub", () => {
  test("captures requests instead of hitting the network", async () => {
    installFetchStub({ status: "ok" });
    const mg = newClient();
    await mg.health();
    expect(captured).toHaveLength(1);
    expect(captured[0].url).toBe(`${BASE}/health`);
    expect(captured[0].method).toBe("GET");
  });

  test("sends the Authorization bearer header", async () => {
    installFetchStub();
    const mg = newClient();
    await mg.capture({ action: "source", label: "x" });
    expect(captured[0].headers["Authorization"]).toBe("Bearer mg_test_offline");
    expect(captured[0].headers["Content-Type"]).toBe("application/json");
    expect(captured[0].headers["X-MindGraph-Request-ID"]).toMatch(/^[A-Za-z0-9._:-]+$/);
  });

  test("adds the normalized MCP hint without changing request bodies", async () => {
    installFetchStub();
    const mg = new MindGraph({
      baseUrl: BASE,
      apiKey: "mg_test_offline",
      telemetrySurface: "mcp",
    });
    await mg.retrieveContext({ query: "customer requirements" });
    expect(captured[0].headers["X-MindGraph-Surface"]).toBe("mcp");
    expect(captured[0].body).toEqual({ query: "customer requirements" });
  });
});

describe("retrieve context recorded-time read", () => {
  test("forwards known_on and returns the echoed block", async () => {
    installFetchStub({
      graph: { nodes: [], edges: [] },
      known_on: { date: "2026-05-01", changed_since: 0, expansion: "skipped", pool_short: false },
    });
    const mg = newClient();
    const res = await mg.retrieveContext({ query: "contract term", known_on: "2026-05-01" });
    expect(captured[0].body).toEqual({ query: "contract term", known_on: "2026-05-01" });
    expect(res.known_on?.date).toBe("2026-05-01");
  });

  test("refuses an answer from a server that ignored known_on", async () => {
    // Failure prevented: an older server drops the unknown field and returns
    // today's graph, which the caller would read as the past.
    installFetchStub({ graph: { nodes: [], edges: [] } });
    const mg = newClient();
    await expect(mg.retrieveContext({ query: "contract term", known_on: "2026-05-01" })).rejects.toMatchObject({
      name: "MindGraphError",
      code: "known_on_ignored",
    });
  });

  test("a request without known_on needs no echo", async () => {
    installFetchStub({ graph: { nodes: [], edges: [] } });
    const mg = newClient();
    await expect(mg.retrieveContext({ query: "contract term" })).resolves.toBeDefined();
  });
});

describe("retrieve context world-time filters", () => {
  test("forwards as_of and the occurrence window unchanged", async () => {
    installFetchStub({ graph: { nodes: [], edges: [] } });
    const mg = newClient();
    await mg.retrieveContext({
      query: "pilot budget",
      as_of: "2024-09-15",
      occurred_from: "2024-01",
      occurred_to: "2024-06",
    });
    expect(captured[0].body).toEqual({
      query: "pilot budget",
      as_of: "2024-09-15",
      occurred_from: "2024-01",
      occurred_to: "2024-06",
    });
  });
});

// ---------------------------------------------------------------------------
// Contract-driven conformance: each cognitive method must build the request
// that the canonical contract says it should.
// ---------------------------------------------------------------------------
describe("cognitive method wire-contract conformance", () => {
  for (const entry of CONTRACT) {
    test(`${entry.method} -> ${entry.httpMethod} ${entry.endpoint}${
      entry.action ? ` (action=${entry.action})` : " (action-less)"
    }`, async () => {
      installFetchStub();
      const mg = newClient();
      const fn = (mg as unknown as Record<string, unknown>)[entry.method];
      expect(typeof fn, `SDK is missing method ${entry.method}`).toBe("function");

      await (fn as (...a: unknown[]) => Promise<unknown>).apply(mg, entry.args);

      expect(captured.length, `${entry.method} sent no request`).toBeGreaterThan(0);
      const req = captured[captured.length - 1];

      // endpoint + http method
      expect(req.url).toBe(`${BASE}${entry.endpoint}`);
      expect(req.method).toBe(entry.httpMethod);

      const body = (req.body ?? {}) as Record<string, unknown>;

      // action (or action-less)
      if (entry.action === null) {
        expect(
          "action" in body,
          `${entry.method} hits monolithic ${entry.endpoint} which takes NO action field`,
        ).toBe(false);
      } else {
        expect(body.action, `${entry.method} action mismatch`).toBe(entry.action);
        // the action must be a valid value for this endpoint
        const valid = ENDPOINT_ACTIONS[entry.endpoint];
        expect(
          valid?.includes(entry.action),
          `action "${entry.action}" not valid for ${entry.endpoint}`,
        ).toBe(true);
      }

      // required fields present
      for (const f of entry.requiredFields ?? []) {
        expect(f in body, `${entry.method} missing required field "${f}"`).toBe(true);
      }

      // array-typed fields really are arrays
      for (const f of entry.arrayFields ?? []) {
        expect(Array.isArray(body[f]), `${entry.method} field "${f}" must be an array`).toBe(true);
      }

      // forbidden fields absent (field-name conventions, e.g. start_uid not uid)
      for (const f of entry.forbiddenFields ?? []) {
        expect(f in body, `${entry.method} must NOT send field "${f}"`).toBe(false);
      }
    });
  }
});

// ---------------------------------------------------------------------------
// Field-name convention spot-checks (CLAUDE.md "SDK-Server Field Name
// Conventions"): traverse path uses start_uid + end_uid (NOT from_uid/to_uid).
// ---------------------------------------------------------------------------
describe("field-name conventions", () => {
  test("series helpers use the single action-dispatch endpoint", async () => {
    installFetchStub();
    const mg = newClient();
    await mg.appendSeries({
      series_uid: "series-1",
      points: [{ t: 1_000_000, value: 42 }],
    });
    expect(captured[0].url).toBe(`${BASE}/reality/series`);
    expect(captured[0].body).toEqual({
      action: "append",
      series_uid: "series-1",
      points: [{ t: 1_000_000, value: 42 }],
    });

    captured.length = 0;
    await mg.batchLatestSeries(["lead-1", "lead-2"], {
      series_names: ["ARR"],
      project_uid: "project-1",
    });
    expect(captured[0].body).toEqual({
      action: "batch_latest",
      entity_uids: ["lead-1", "lead-2"],
      series_names: ["ARR"],
      project_uid: "project-1",
    });

    captured.length = 0;
    await mg.batchAggregateSeries({
      series_uids: ["series-1", "series-2"],
      from: 1,
      to: 2,
      bucket: "quarter",
      agg: "mean",
    });
    expect(captured[0].body).toEqual({
      action: "batch_aggregate",
      series_uids: ["series-1", "series-2"],
      from: 1,
      to: 2,
      bucket: "quarter",
      agg: "mean",
    });
  });

  test("traverse path uses start_uid + end_uid (not from_uid/to_uid)", async () => {
    installFetchStub();
    const mg = newClient();
    await mg.traverse({ action: "path", start_uid: "a", end_uid: "b" });
    const body = captured[0].body as Record<string, unknown>;
    expect(body.start_uid).toBe("a");
    expect(body.end_uid).toBe("b");
    expect("from_uid" in body).toBe(false);
    expect("to_uid" in body).toBe(false);
  });

  test("epistemicSupport calls POST /traverse with action epistemic_support", async () => {
    installFetchStub({
      mode: "epistemic_support",
      start_uid: "c1",
      k: 2,
      max_hops: 4,
      has_broken_dependency: true,
      survival_status: "partially_invalidated",
      score_semantics: "ranking_triage_not_bayesian_posterior",
      chains: [
        {
          node_uids: ["c1", "e2"],
          labels: ["Conclusion", "Evidence 2"],
          support_cost: 0.5798,
          derived_confidence: 0.56,
          hop_count: 1,
        },
      ],
    });
    const mg = newClient();
    const res = await mg.epistemicSupport("c1", { k: 2, max_hops: 4 });
    expect(captured[0].url).toBe(`${BASE}/traverse`);
    expect(captured[0].body).toEqual({
      action: "epistemic_support",
      start_uid: "c1",
      k: 2,
      max_hops: 4,
    });
    expect(res.survival_status).toBe("partially_invalidated");
    expect(res.score_semantics).toBe("ranking_triage_not_bayesian_posterior");
    expect(res.chains).toHaveLength(1);
  });

  test("navigate sends a listing move to POST /navigate unchanged", async () => {
    installFetchStub({
      move: "follow",
      from: ["n:cause"],
      state: "found",
      shown: 1,
      more_available: 2,
      stopped: "item limit (1)",
      items: [
        {
          handle: "n:fix",
          uid: "fix",
          type: "Decision",
          title: "Ship 2.4.1",
          text: "Ship 2.4.1 to every tenant",
          reached: "decided from [n:cause]",
          standing: { state: "current" },
        },
      ],
      bad_handles: [],
      notes: [],
      next: [{ action: "more", token: "nv1.abc" }, { action: "follow", handles: ["n:fix"] }],
      token: "nv1.abc",
      budget_tokens: 4000,
      used_tokens: 60,
      text: "follow from [n:cause] · 1 items shown",
    });
    const mg = newClient();
    const res = await mg.navigate({
      action: "follow",
      handles: ["n:cause"],
      direction: "out",
      depth: 2,
      limit: 1,
    });
    expect(captured[0].url).toBe(`${BASE}/navigate`);
    expect(captured[0].method).toBe("POST");
    expect(captured[0].body).toEqual({
      action: "follow",
      handles: ["n:cause"],
      direction: "out",
      depth: 2,
      limit: 1,
    });
    expect(res.state).toBe("found");
    expect(res.items[0].handle).toBe("n:fix");
    expect(res.next[0]).toEqual({ action: "more", token: "nv1.abc" });

    await mg.navigate({ action: "more", token: res.token! });
    expect(captured[1].body).toEqual({ action: "more", token: "nv1.abc" });
  });

  test("navigate context returns the working-set block", async () => {
    installFetchStub({
      graph: { nodes: [], edges: [] },
      context_text: "rendered",
      working_set: {
        token: "ws1.t",
        turn: 2,
        reread: false,
        entered: [{ uid: "a", label: "A" }],
        kept: [],
        left: [{ uid: "b", label: "B", reason: "faded" }],
        changed: [],
        strength: { nothing_strong: false },
        parameters: { rounds: 3, cue_decay: 0.7, cue_horizon_turns: 8, pool_min: 64, cues: 2, pins: 0, drops: 0 },
      },
    });
    const mg = newClient();
    const res = await mg.navigate({
      action: "context",
      text: "pool limit",
      token: "ws1.prev",
      focus: ["n:cause"],
    });
    expect(captured[0].url).toBe(`${BASE}/navigate`);
    expect(captured[0].body).toEqual({
      action: "context",
      text: "pool limit",
      token: "ws1.prev",
      focus: ["n:cause"],
    });
    expect(res.working_set?.token).toBe("ws1.t");
    expect(res.working_set?.left[0].reason).toBe("faded");
  });

  test("navigate check returns support and standing per item", async () => {
    installFetchStub({
      move: "check",
      from: ["n:rollback"],
      state: "found",
      shown: 1,
      items: [
        {
          handle: "n:rollback",
          uid: "rollback",
          title: "Roll back the pool change",
          support: {
            verdict: "weakened",
            text: "weakened: it or one of its premises was replaced, contradicted or withdrawn; 1 chain still stands",
            chains: [["n:rollback", "n:cause"]],
            hop_limit_reached: false,
            more_chains: false,
            max_hops: 12,
          },
          head: { state: "superseded", text: "superseded by [n:fix]", heads: ["n:fix"] },
        },
      ],
      bad_handles: [],
      next: [],
      used_tokens: 40,
      text: "check [n:rollback]",
    });
    const res = await newClient().navigate({ action: "check", handles: ["n:rollback"] });
    expect(captured[0].body).toEqual({ action: "check", handles: ["n:rollback"] });
    expect(res.items[0].support.verdict).toBe("weakened");
    expect(res.items[0].support.chains[0]).toEqual(["n:rollback", "n:cause"]);
    expect(res.items[0].head.heads).toEqual(["n:fix"]);
    expect(res.items[0].assessment).toBeUndefined();
  });

  test("navigate check preserves optional diagnostics and complete witness groups", async () => {
    const witness = (uid: string) => ({ uid, title: uid.toUpperCase(), version: 3 });
    const assessment = {
      status: "supported", reason: "complete_visible_witness", target_version: 2,
      display_limited: false, witnesses: [[witness("a"), witness("b")], [witness("c")]],
    };
    installFetchStub({
      move: "check", items: [{
        uid: "x", title: "X", handle: "n:x",
        head: { state: "current", text: "current", heads: [] },
        support: { verdict: "stands", chains: [], text: "stands", more_chains: false, hop_limit_reached: false, max_hops: 12 },
        atms: { status: "supported", minimal_witnesses: [["a", "b"], ["c"]], witness_limit_reached: false },
        cycle: { node_uids: ["x", "b"], edge_types: ["DEPENDS_ON", "SUPERSEDES"] },
        assessment,
      }],
    });
    const { items: [item] } = await newClient().navigate({ action: "check", handles: ["n:x"] });
    expect(item.assessment?.witnesses[0].map(v => v.uid)).toEqual(["a", "b"]);
    expect(item.atms?.minimal_witnesses[1]).toEqual(["c"]);
    expect(item.cycle?.node_uids).toContain("x");
    expect(item.head.unreviewed_fan_in).toBeUndefined();
  });

  test("navigate surfaces an unbuilt move as a typed error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ error: "the `check` move is not built yet", code: "move_not_built" }),
          { status: 501 },
        ),
      ),
    );
    await expect(newClient().navigate({ action: "check", handles: ["n:fix"] })).rejects.toMatchObject({
      status: 501,
      code: "move_not_built",
    });
  });

  test("typed traversal shortcuts normalize serde-tagged custom edge types", async () => {
    installFetchStub({
      mode: "neighborhood",
      start_uid: "decision-1",
      steps: [
        {
          node_uid: "evidence-1",
          label: "Decision evidence",
          node_type: { Custom: "DecisionEvidence" },
          edge_type: { Custom: "SUPPORTED_BY" },
          depth: 1,
          parent_uid: "decision-1",
        },
      ],
    });
    const mg = newClient();

    const steps = await mg.neighborhood("decision-1", 2);

    expect(steps).toHaveLength(1);
    expect(steps[0].edge_type).toBe("SUPPORTED_BY");
    expect(steps[0].node_type).toBe("DecisionEvidence");
    expect(steps[0].node_uid).toBe("evidence-1");
    expect(captured[0].body).toEqual({
      action: "neighborhood",
      start_uid: "decision-1",
      max_depth: 2,
    });
  });

  test("argument endpoint is monolithic with an evidence ARRAY", async () => {
    installFetchStub();
    const mg = newClient();
    await mg.argue({
      claim: { label: "C" },
      evidence: [{ label: "E1" }, { label: "E2" }],
    });
    const req = captured[0];
    expect(req.url).toBe(`${BASE}/epistemic/argument`);
    const body = req.body as Record<string, unknown>;
    expect("action" in body).toBe(false);
    expect(Array.isArray(body.evidence)).toBe(true);
    expect((body.evidence as unknown[]).length).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// /retrieve action-set parity: the SDK must be able to send EVERY canonical
// retrieve action through the generic retrieve() method (runtime wire check;
// independent of the TS type enum, which has a known R4 gap).
// ---------------------------------------------------------------------------
describe("/retrieve action set", () => {
  for (const action of RETRIEVE_ACTIONS) {
    test(`retrieve() forwards action=${action} verbatim`, async () => {
      installFetchStub([]);
      const mg = newClient();
      // Cast through unknown: at runtime retrieve() forwards the body as-is;
      // a couple actions are missing from the static type (documented R4 gap).
      await mg.retrieve({ action } as unknown as Parameters<MindGraph["retrieve"]>[0]);
      const req = captured[0];
      expect(req.url).toBe(`${BASE}/retrieve`);
      const body = req.body as Record<string, unknown>;
      expect(body.action).toBe(action);
    });
  }

  test("ENDPOINT_ACTIONS['/retrieve'] equals the canonical RETRIEVE_ACTIONS set", () => {
    expect([...ENDPOINT_ACTIONS["/retrieve"]].sort()).toEqual([...RETRIEVE_ACTIONS].sort());
  });
});

// ---------------------------------------------------------------------------
// Monolithic endpoints registry sanity.
// ---------------------------------------------------------------------------
describe("monolithic endpoints", () => {
  test("argument, distill, remember and forget are registered as action-less", () => {
    expect([...ACTIONLESS_ENDPOINTS].sort()).toEqual([
      "/epistemic/argument",
      "/memory/distill",
      "/memory/forget",
      "/memory/remember",
    ]);
  });
});

// ---------------------------------------------------------------------------
// KNOWN R4 DIVERGENCES (allowlist).
//
// These assert the SDK's CURRENT, documented-divergent behavior. They pass
// today (so they don't break CI) AND fail if anyone silently changes the
// behavior away from what R4 documented — at which point the change must be a
// deliberate owner decision that updates this allowlist.
// ---------------------------------------------------------------------------
describe("known R4 divergences (documented, allowlisted)", () => {
  test("allowlist is complete (4 documented R4 divergences)", () => {
    expect(KNOWN_DIVERGENCES.map((d) => d.id).sort()).toEqual([
      "R4-1-addClaim",
      "R4-2-addEvidence",
      "R4-4-getArticleBySubject",
      "R4-5-request-timeout",
    ]);
  });

  test("[R4-1] addClaim hits /epistemic/argument as a Claim (NOT inquiry/hypothesis)", async () => {
    installFetchStub();
    const mg = newClient();
    await mg.addClaim("Label", "content", 0.8);
    const req = captured[0];
    // CURRENT TS behavior: argument endpoint, action-less, structured claim obj.
    expect(req.url).toBe(`${BASE}/epistemic/argument`);
    const body = req.body as Record<string, unknown>;
    expect("action" in body).toBe(false);
    expect(body).toHaveProperty("claim");
    const claim = body.claim as Record<string, unknown>;
    expect(claim.label).toBe("Label");
    // Divergence marker: it does NOT route to /epistemic/inquiry like Py.
    expect(req.url).not.toBe(`${BASE}/epistemic/inquiry`);
  });

  test("[R4-2] addEvidence sends evidence as an ARRAY + props (NOT a single object)", async () => {
    installFetchStub();
    const mg = newClient();
    await mg.addEvidence("Ev label", "Ev description");
    const req = captured[0];
    expect(req.url).toBe(`${BASE}/epistemic/argument`);
    const body = req.body as Record<string, unknown>;
    expect(Array.isArray(body.evidence)).toBe(true);
    const ev0 = (body.evidence as Record<string, unknown>[])[0];
    expect(ev0.label).toBe("Ev label");
    expect((ev0.props as Record<string, unknown>).description).toBe("Ev description");
    // Divergence marker: TS does NOT send a `summary` (Py's object form does).
    expect("summary" in ev0).toBe(false);
  });

  test("[R4-4] getArticleBySubject swallows ALL errors as null (not 404-only)", async () => {
    // Make fetch return a 500 — TS must STILL resolve to null (the divergence).
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 500 })),
    );
    const mg = newClient();
    const r = await mg.getArticleBySubject("subj-uid");
    expect(r).toBeNull();
  });

  test("[R4-5] request() has no timeout (no AbortSignal attached to fetch init)", async () => {
    let sawSignal = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: unknown, init?: RequestInit) => {
        if (init && "signal" in init && init.signal != null) sawSignal = true;
        return new Response("{}", { status: 200 });
      }),
    );
    const mg = newClient();
    await mg.capture({ action: "source", label: "x" });
    // CURRENT TS behavior: no timeout => no AbortSignal on the request.
    expect(sawSignal).toBe(false);
  });
});

describe("[C43] path-segment encoding", () => {
  // Every uid/id below is caller-supplied, and in agent deployments the caller
  // is frequently a model. Each test asserts the *escaped* URL exactly, so it
  // fails if `seg()` is dropped from that call site — a `toContain` check on
  // the encoded form would also pass on a raw path that merely happened to
  // include the substring.
  beforeEach(() => installFetchStub());

  test("a traversal payload cannot climb out of its route", async () => {
    await newClient().getNode("../../v1/orgs");
    expect(captured[0].url).toBe(`${BASE}/node/..%2F..%2Fv1%2Forgs`);
    // The decisive property: no additional real path separator reached the URL.
    expect(new URL(captured[0].url).pathname).toBe("/node/..%2F..%2Fv1%2Forgs");
  });

  test("a uid cannot forge a query string", async () => {
    await newClient().getJob("job-1?admin=true");
    expect(captured[0].url).toBe(`${BASE}/jobs/job-1%3Fadmin%3Dtrue`);
    expect(new URL(captured[0].url).search).toBe("");
  });

  test("a uid cannot truncate the path with a fragment", async () => {
    await newClient().getAliases("uid-1#");
    expect(captured[0].url).toBe(`${BASE}/aliases/uid-1%23`);
    expect(new URL(captured[0].url).hash).toBe("");
  });

  test("every segment of a multi-segment path is encoded, not just the first", async () => {
    await newClient().deleteOntologyObjectType("schema/../x", "type/../y");
    expect(captured[0].url).toBe(
      `${BASE}/v1/ontology/schemas/schema%2F..%2Fx/object-types/type%2F..%2Fy`,
    );
  });

  test("legitimate query strings are still sent as query strings", async () => {
    // The guard against over-applying `seg()`: encoding a whole assembled path
    // would escape the `?` and turn the query into part of the last segment.
    await newClient().listArticles({ search: "a b", article_type: "entity" });
    const url = new URL(captured[0].url);
    expect(url.pathname).toBe("/wiki/articles");
    expect(url.searchParams.get("search")).toBe("a b");
    expect(url.searchParams.get("article_type")).toBe("entity");
  });
});

describe("[B3] 503 retry honors Retry-After", () => {
  test("uses the server's Retry-After delta-seconds instead of backoff", async () => {
    vi.useFakeTimers();
    try {
      const calls: number[] = [];
      let attempt = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          calls.push(Date.now());
          attempt += 1;
          if (attempt === 1) {
            return new Response("busy", {
              status: 503,
              headers: { "Retry-After": "2" },
            });
          }
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }),
      );
      const promise = new MindGraph({
        baseUrl: BASE,
        apiKey: "mg_test_offline",
      }).getNode("uid-1");
      await vi.advanceTimersByTimeAsync(1999);
      expect(attempt).toBe(1); // still waiting on the server's hint
      await vi.advanceTimersByTimeAsync(1);
      await promise;
      expect(attempt).toBe(2);
      expect(calls[1] - calls[0]).toBe(2000);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  test("caps a hostile Retry-After at 10s and falls back to backoff without one", async () => {
    vi.useFakeTimers();
    try {
      let attempt = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          attempt += 1;
          if (attempt === 1) {
            return new Response("busy", {
              status: 503,
              headers: { "Retry-After": "86400" },
            });
          }
          if (attempt === 2) {
            // No Retry-After: legacy servers keep the old backoff path.
            return new Response("busy", { status: 503 });
          }
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }),
      );
      const promise = new MindGraph({
        baseUrl: BASE,
        apiKey: "mg_test_offline",
      }).getNode("uid-1");
      await vi.advanceTimersByTimeAsync(10_000); // hostile header capped
      expect(attempt).toBe(2);
      await vi.advanceTimersByTimeAsync(60_000); // default backoff for attempt 2
      await promise;
      expect(attempt).toBe(3);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe("recursive-Datalog wire methods", () => {
  test("forage, paretoPaths, atmsSupport, detectCycles, thematicHighways, and include_forage forward exact wire shapes", async () => {
    installFetchStub({ mode: "forage", items: [] });
    const mg = newClient();
    await mg.forage("Zephyr Harbor", { k: 8, occurred_before: "2026-09-01" });
    expect(captured[0].url).toBe(`${BASE}/retrieve`);
    expect(captured[0].body).toEqual({
      action: "forage",
      query: "Zephyr Harbor",
      k: 8,
      occurred_before: "2026-09-01",
    });

    await mg.retrieveContext({ query: "Zephyr Harbor", include_forage: false });
    expect(captured[1].url).toBe(`${BASE}/retrieve/context`);
    expect(captured[1].body).toMatchObject({ query: "Zephyr Harbor", include_forage: false });

    await mg.paretoPaths("n-1", { end_uid: "n-2", max_hops: 4 });
    expect(captured[2].url).toBe(`${BASE}/traverse`);
    expect(captured[2].body).toEqual({
      action: "pareto_paths",
      start_uid: "n-1",
      end_uid: "n-2",
      max_hops: 4,
    });

    await mg.atmsSupport("n-1", { target_uids: ["n-2"], max_hops: 6 });
    expect(captured[3].body).toEqual({
      action: "atms_support",
      start_uid: "n-1",
      target_uids: ["n-2"],
      max_hops: 6,
    });

    await mg.detectCycles("n-1", { edge_types: ["SUPERSEDES"], max_hops: 8 });
    expect(captured[4].body).toEqual({
      action: "cycles",
      start_uid: "n-1",
      edge_types: ["SUPERSEDES"],
      max_hops: 8,
    });

    await mg.thematicHighways("n-1", { k: 5, max_distance: 0.45 });
    expect(captured[5].body).toEqual({
      action: "thematic_highways",
      start_uid: "n-1",
      k: 5,
      max_distance: 0.45,
    });

    expect(canRetryRequest("POST", "/retrieve", captured[0].body)).toBe(true);
    expect(canRetryRequest("POST", "/traverse", captured[2].body)).toBe(true);
    expect(canRetryRequest("POST", "/traverse", captured[3].body)).toBe(true);
    expect(canRetryRequest("POST", "/traverse", captured[4].body)).toBe(true);
    expect(canRetryRequest("POST", "/traverse", captured[5].body)).toBe(true);
  });
});

describe("Batch CX-2.1 edge props contract (T-X09)", () => {
  test("addEdge, getEdges, and getEdgeBetween preserve About.role and Causes props", async () => {
    installFetchStub([
      {
        uid: "e-about",
        from_uid: "c-1",
        to_uid: "ent-1",
        edge_type: "ABOUT",
        props: { _type: "About", role: "subject" },
      },
      {
        uid: "e-causes",
        from_uid: "ev-1",
        to_uid: "ev-2",
        edge_type: "CAUSES",
        props: {
          _type: "Causes",
          mechanism_uid: "mech-1",
          necessity: "contributory",
          lag: "2 days",
          confidence_basis: "rct",
        },
      },
    ]);
    const mg = newClient();

    await mg.addEdge({
      from_uid: "c-1",
      to_uid: "ent-1",
      edge_type: "About",
      props: { role: "subject" },
    });
    expect(captured[0].url).toBe(`${BASE}/edge`);
    expect(captured[0].body).toEqual({
      from_uid: "c-1",
      to_uid: "ent-1",
      edge_type: "About",
      props: { _type: "About", role: "subject" },
    });

    await mg.addEdge({
      from_uid: "ev-1",
      to_uid: "ev-2",
      edge_type: "Causes",
      props: {
        mechanism_uid: "mech-1",
        necessity: "contributory",
        lag: "2 days",
        confidence_basis: "rct",
      },
    });
    expect(captured[1].url).toBe(`${BASE}/edge`);
    expect(captured[1].body).toEqual({
      from_uid: "ev-1",
      to_uid: "ev-2",
      edge_type: "Causes",
      props: {
        _type: "Causes",
        mechanism_uid: "mech-1",
        necessity: "contributory",
        lag: "2 days",
        confidence_basis: "rct",
      },
    });

    const edges = await mg.getEdges({ from_uid: "c-1" });
    expect(captured[2].url).toBe(`${BASE}/edges?from_uid=c-1`);
    expect(edges[0].edge_type).toBe("ABOUT");
    expect(edges[0].props).toEqual({ _type: "About", role: "subject" });
    expect(edges[1].edge_type).toBe("CAUSES");
    expect(edges[1].props).toEqual({
      _type: "Causes",
      mechanism_uid: "mech-1",
      necessity: "contributory",
      lag: "2 days",
      confidence_basis: "rct",
    });

    await mg.getEdgeBetween({ from_uid: "ev-1", to_uid: "ev-2", edge_type: "CAUSES" });
    expect(captured[3].url).toBe(`${BASE}/edge/between?from_uid=ev-1&to_uid=ev-2&edge_type=CAUSES`);
  });
});

describe("Batch CX-3.1 Exhibit node and ExhibitOf / Depicts / About.callout contract (T-X09/T-X13)", () => {
  test("addNode and getNode preserve full and minimal ExhibitProps with Reality layer", async () => {
    const fullProps: import("./index.js").ExhibitProps = {
      exhibit_kind: "chart",
      label_in_doc: "Figure 2",
      caption: "Quarterly revenue growth",
      visual_summary: "Bar chart showing Q1=108M and Q2=114M",
      ocr_text: "Q1 108 Q2 114",
      asset_key: "org-1/doc-1/fig-2.png",
      thumbnail_key: "org-1/doc-1/fig-2-thumb.png",
      sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      source_withheld: "redacted_pii",
      mime_type: "image/png",
      dimensions_px: [1200, 800],
      page: 4,
      bbox_norm: [0.1, 0.2, 0.9, 0.6],
      structured_data: { columns: ["Q1", "Q2"], rows: [[108, 114]] },
    };
    const fullNode: import("./index.js").ExhibitNode = {
      uid: "ex-1",
      label: "Figure 2: Quarterly revenue growth",
      summary: "Bar chart showing Q1=108M and Q2=114M",
      node_type: "Exhibit",
      layer: "reality",
      confidence: 0.95,
      salience: 0.8,
      props: fullProps,
      created_at: 1700000000,
      updated_at: 1700000000,
      tombstone_at: null,
    };
    const minimalProps: import("./index.js").ExhibitProps = {
      exhibit_kind: "table",
      visual_summary: "Summary table",
    };
    installFetchStub(fullNode);
    const mg = newClient();

    const created = await mg.addNode({
      label: "Figure 2: Quarterly revenue growth",
      node_type: "Exhibit",
      props: fullProps as Record<string, unknown>,
    });
    expect(captured[0].url).toBe(`${BASE}/node`);
    expect(captured[0].body).toEqual({
      label: "Figure 2: Quarterly revenue growth",
      node_type: "Exhibit",
      props: { _type: "Exhibit", ...fullProps },
    });
    expect(created.node_type).toBe("Exhibit");
    expect(created.layer).toBe("reality");
    expect(created.props).toEqual(fullProps);

    await mg.addNode({
      label: "Table 1",
      node_type: "Exhibit",
      props: minimalProps as Record<string, unknown>,
    });
    expect(captured[1].body).toEqual({
      label: "Table 1",
      node_type: "Exhibit",
      props: { _type: "Exhibit", exhibit_kind: "table", visual_summary: "Summary table" },
    });

    const fetched = await mg.getNode("ex-1");
    expect(captured[2].url).toBe(`${BASE}/node/ex-1`);
    expect(fetched.node_type).toBe("Exhibit");
    expect(fetched.props).toEqual(fullProps);
  });

  test("addEdge, getEdges, and getEdgeBetween preserve ExhibitOf, Depicts, and About.callout", async () => {
    const depictsWithRole: import("./index.js").DepictsProps = { role: "primary_subject" };
    const depictsLegacy: import("./index.js").DepictsProps = {};
    const aboutCallout: import("./index.js").AboutProps = { role: "callout" };
    const aboutLegacy: import("./index.js").AboutProps = {};

    installFetchStub([
      {
        uid: "e-exhibit-of",
        from_uid: "ex-1",
        to_uid: "doc-1",
        edge_type: "EXHIBIT_OF",
        props: { _type: "ExhibitOf" },
      },
      {
        uid: "e-depicts-role",
        from_uid: "ex-1",
        to_uid: "ent-1",
        edge_type: "DEPICTS",
        props: { _type: "Depicts", role: "primary_subject" },
      },
      {
        uid: "e-depicts-empty",
        from_uid: "ex-1",
        to_uid: "ent-2",
        edge_type: "DEPICTS",
        props: { _type: "Depicts" },
      },
      {
        uid: "e-about-callout",
        from_uid: "c-1",
        to_uid: "ex-1",
        edge_type: "ABOUT",
        props: { _type: "About", role: "callout" },
      },
      {
        uid: "e-about-empty",
        from_uid: "c-2",
        to_uid: "ent-1",
        edge_type: "ABOUT",
        props: { _type: "About" },
      },
    ]);
    const mg = newClient();

    await mg.addEdge({
      from_uid: "ex-1",
      to_uid: "ent-1",
      edge_type: "Depicts",
      props: depictsWithRole as Record<string, unknown>,
    });
    expect(captured[0].body).toEqual({
      from_uid: "ex-1",
      to_uid: "ent-1",
      edge_type: "Depicts",
      props: { _type: "Depicts", role: "primary_subject" },
    });

    await mg.addEdge({
      from_uid: "ex-1",
      to_uid: "ent-2",
      edge_type: "Depicts",
      props: depictsLegacy as Record<string, unknown>,
    });
    expect(captured[1].body).toEqual({
      from_uid: "ex-1",
      to_uid: "ent-2",
      edge_type: "Depicts",
      props: { _type: "Depicts" },
    });

    await mg.addEdge({
      from_uid: "c-1",
      to_uid: "ex-1",
      edge_type: "About",
      props: aboutCallout as Record<string, unknown>,
    });
    expect(captured[2].body).toEqual({
      from_uid: "c-1",
      to_uid: "ex-1",
      edge_type: "About",
      props: { _type: "About", role: "callout" },
    });

    await mg.addEdge({
      from_uid: "c-2",
      to_uid: "ent-1",
      edge_type: "About",
      props: aboutLegacy as Record<string, unknown>,
    });
    expect(captured[3].body).toEqual({
      from_uid: "c-2",
      to_uid: "ent-1",
      edge_type: "About",
      props: { _type: "About" },
    });

    const edges = await mg.getEdges({ from_uid: "ex-1" });
    expect(captured[4].url).toBe(`${BASE}/edges?from_uid=ex-1`);
    expect(edges[0].edge_type).toBe("EXHIBIT_OF");
    expect(edges[0].props).toEqual({ _type: "ExhibitOf" });
    expect(edges[1].edge_type).toBe("DEPICTS");
    expect(edges[1].props).toEqual({ _type: "Depicts", role: "primary_subject" });
    expect(edges[2].edge_type).toBe("DEPICTS");
    expect(edges[2].props).toEqual({ _type: "Depicts" });
    expect(edges[3].edge_type).toBe("ABOUT");
    expect(edges[3].props).toEqual({ _type: "About", role: "callout" });
    expect(edges[4].edge_type).toBe("ABOUT");
    expect(edges[4].props).toEqual({ _type: "About" });

    await mg.getEdgeBetween({ from_uid: "ex-1", to_uid: "doc-1", edge_type: "EXHIBIT_OF" });
    expect(captured[5].url).toBe(
      `${BASE}/edge/between?from_uid=ex-1&to_uid=doc-1&edge_type=EXHIBIT_OF`,
    );

    await mg.getEdgeBetween({ from_uid: "ex-1", to_uid: "ent-1", edge_type: "DEPICTS" });
    expect(captured[6].url).toBe(
      `${BASE}/edge/between?from_uid=ex-1&to_uid=ent-1&edge_type=DEPICTS`,
    );
  });
});

describe("Obsidian Full calls", () => {
  test("ingest carries space_uid; documents list by source_uri prefix; node provenance", async () => {
    installFetchStub({ documents: [], offset: 0, limit: 100, has_more: false });
    const client = newClient();
    await client.ingestDocument({
      content: "note",
      title: "Note",
      source_uri: "obsidian://vault/note",
      space_uid: "space:agent:mcp:mindgraph-obsidian:u1",
    });
    expect(captured[0].body).toMatchObject({ space_uid: "space:agent:mcp:mindgraph-obsidian:u1" });

    await client.listDocuments({ source_uri_prefix: "obsidian://vault/a b&c", limit: 50, offset: 100 });
    const listed = new URL(captured[1].url);
    expect(captured[1].method).toBe("GET");
    expect(listed.pathname).toBe("/ingest/documents");
    expect(listed.searchParams.get("source_uri_prefix")).toBe("obsidian://vault/a b&c");
    expect(listed.searchParams.get("limit")).toBe("50");
    expect(listed.searchParams.get("offset")).toBe("100");

    await client.getNodeProvenance("uid/1");
    expect(new URL(captured[2].url).pathname).toBe("/node/uid%2F1/provenance");
  });
});
