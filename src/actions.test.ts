import { afterEach, expect, expectTypeOf, it, vi } from "vitest";
import { MindGraph, type CurationCounts, type ForageResponse, type RetrieveRequest } from "./index.js";
import type * as SDK from "./index.js";
import { ACTIONS } from "./contract.fixture.js";

afterEach(() => vi.unstubAllGlobals());

it("matches every action in the cognitive endpoint fixture in both directions", () => {
  type Requests = {
    "/reality/capture": SDK.CaptureRequest;
    "/reality/entity": SDK.EntityRequest;
    "/reality/series": SDK.SeriesRequest;
    "/epistemic/inquiry": SDK.InquiryRequest;
    "/epistemic/structure": SDK.StructureRequest;
    "/intent/commitment": SDK.CommitmentRequest;
    "/intent/deliberation": SDK.DeliberationRequest;
    "/action/procedure": SDK.ProcedureRequest;
    "/action/risk": SDK.RiskRequest;
    "/memory/session": SDK.SessionRequest;
    "/memory/config": SDK.MemoryConfigRequest;
    "/memory/sync": SDK.MemorySyncRequest;
    "/agent/plan": SDK.PlanRequest;
    "/agent/governance": SDK.GovernanceRequest;
    "/agent/execution": SDK.ExecutionRequest;
    "/retrieve": SDK.RetrieveRequest;
    "/traverse": SDK.TraverseRequest;
    "/evolve": SDK.EvolveRequest;
  };
  type Actual = { [K in keyof Requests]: Requests[K]["action"] };
  type Expected = { -readonly [K in keyof typeof ACTIONS]: (typeof ACTIONS)[K][number] };
  expectTypeOf<Actual>().toEqualTypeOf<Expected>();
  for (const actions of Object.values(ACTIONS)) expect(new Set(actions).size).toBe(actions.length);
});

it("narrows retrieval responses by action and preserves the raw object", async () => {
  const client = new MindGraph({ baseUrl: "https://example.invalid" });
  const counts = { contradictions: 1, merge_candidates: 0, stale_derivations: 2 };
  const forage = { mode: "forage", items: [], query: "test", returned_count: 0 };
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const { action } = JSON.parse(init.body as string);
    return new Response(JSON.stringify(action === "forage" ? forage : action === "curation_counts" ? counts : []));
  });
  vi.stubGlobal("fetch", fetch);
  const a = await client.retrieve({ action: "forage", query: "test" });
  const b = await client.retrieve({ action: "curation_counts" });
  const c = await client.retrieve({ action: "recent" });
  expectTypeOf(a).toEqualTypeOf<ForageResponse>();
  expectTypeOf(b).toEqualTypeOf<CurationCounts>();
  expectTypeOf(c).toEqualTypeOf<unknown[]>();
  const generic = (req: RetrieveRequest) => client.retrieve(req);
  expectTypeOf(generic).returns.resolves.toEqualTypeOf<ForageResponse | CurationCounts | unknown[]>();
  expect([a, b, c]).toEqual([forage, counts, []]);
});

it("separates historical read bounds from mutation guards", () => {
  const request = (r: SDK.EvolveRequest) => r;
  expect(request({ action: "snapshot", uid: "u", known_on: "2026-01-01" }).action).toBe("snapshot");
  request({ action: "undo_correction", correction_id: "c", as_known_on: "2026-01-01" });
  // @ts-expect-error Snapshot takes one time selector.
  request({ action: "snapshot", uid: "u", version: 3, known_on: "2026-01-01" });
  // @ts-expect-error A historical write guard must be spelled as_known_on.
  request({ action: "correct", uid: "u", expected_version: 1, known_on: "2026-01-01" });
  // @ts-expect-error Document unlinking requires a document UID.
  request({ action: "retract", uid: "u", expected_version: 1, mode: "unlink_document" });
});
