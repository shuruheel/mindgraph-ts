# mindgraph

## Scoped memory API

Requires a server advertising `memory.v1` and an SDK build exposing `memory()`.
The bound Space selects within your credential's access; it grants no access.

```ts
const memory = client.memory({ space_uid: "space:project:alpha" });
if (!(await client.contracts()).contracts.includes("memory.v1")) throw new Error("memory.v1 unavailable");
await memory.remember("Use the staging cluster", { custom_id: "deploy-target" });
const context = await memory.context({ query: "Which cluster?", format: "text", max_tokens: 1000 });
const profile = await memory.profile({ format: "text" });
const page = await memory.list({ limit: 20 });
await memory.forget({ custom_id: "deploy-target" });
```

`include_org_space: true` explicitly adds permitted organization knowledge to
context/profile. `project_uid` intersects reads with Project source membership.
Inspect `complete`, `omitted`, `unavailable` and the named estimated-token budget.
List cursors use live UID order. Keys are Space-local and separate from legacy
organization-wide keys. Forget affects one node; cascade is unsupported. Failures
never silently fall back to a legacy endpoint. See the [Memory API guide](https://mindgraph.cloud/docs/memory).


[![npm](https://img.shields.io/npm/v/mindgraph)](https://www.npmjs.com/package/mindgraph)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

TypeScript client for the [MindGraph Cloud](https://mindgraph.cloud) API — a structured semantic memory graph for AI agents.

## Install

```bash
npm install mindgraph
```

## Quick Start

```typescript
import { MindGraph } from "mindgraph";

const graph = new MindGraph({
  baseUrl: "https://api.mindgraph.cloud",
  apiKey: "mg_...",
});

// Remember something — searchable the moment this resolves
const memory = await graph.remember("User prefers dark mode in every editor", {
  custom_id: "pref:theme", // re-sending this key updates the same memory
});

// Search (BM25 + vector)
const results = await graph.search("what does the user prefer?");

// Forget it later — preview first, then tombstone (reversible)
await graph.forget({ custom_id: "pref:theme" }, { dry_run: true });
await graph.forget({ custom_id: "pref:theme" });

// Or build structure explicitly
const node = await graph.addNode({
  label: "User prefers dark mode",
  node_type: "Preference",
});
await graph.addLink({
  from_uid: node.uid,
  to_uid: "user_abc",
  edge_type: "BelongsTo",
});
```

## API Reference

### Constructor

```typescript
new MindGraph({ baseUrl: string, apiKey?: string, jwt?: string, timeoutMs?: number })
```

### Reality Layer

| Method | Description |
|--------|-------------|
| `capture(req)` | Capture a source, snippet, or observation |
| `entity(req)` | Create, alias, resolve, or merge entities |
| `series(req)` | Call the typed time-series action surface directly |
| `createSeries` / `appendSeries` / `seriesWindow` | Create a Series, append sourced points, and page through a bounded time window |
| `aggregateSeries` / `latestSeries` / `listSeriesForEntity` | Read bounded aggregates, cached latest values, and an entity's Series |
| `batchLatestSeries` / `batchAggregateSeries` / `deleteSeries` | Compare Series across entities or tombstone a Series and its points |
| `findOrCreateEntity(label, props?, agentId?)` | Convenience: create or find an entity by label (generic fallback) |
| `findOrCreatePerson(label, props?, agentId?)` | Find or create a Person entity |
| `findOrCreateOrganization(label, props?, agentId?)` | Find or create an Organization entity |
| `findOrCreateNation(label, props?, agentId?)` | Find or create a Nation entity |
| `findOrCreateEvent(label, props?, agentId?)` | Find or create an Event entity |
| `findOrCreatePlace(label, props?, agentId?)` | Find or create a Place entity |
| `findOrCreateConcept(label, props?, agentId?)` | Find or create a Concept entity |
| `addClaim(label, content, confidence?, agentId?)` | Add a Claim node via the argument endpoint |
| `addEvidence(label, description, agentId?)` | Add an Evidence node attached to a claim |
| `addObservation(label, description, agentId?)` | Add an Observation node |

**Typed entity example:**

```typescript
const person = await graph.findOrCreatePerson("Marie Curie", { nationality: "Polish" });
const org = await graph.findOrCreateOrganization("CERN", { org_type: "intergovernmental" });
const concept = await graph.findOrCreateConcept("Nuclear Physics");

// findOrCreateEntity() still works as a generic fallback for any entity type
const entity = await graph.findOrCreateEntity("Some Entity");
```

### Epistemic Layer

| Method | Description |
|--------|-------------|
| `argue(req)` | Construct a full argument: claim + evidence + warrant + edges |
| `inquire(req)` | Add hypothesis, theory, paradigm, anomaly, assumption, or question |
| `structure(req)` | Add concept, pattern, mechanism, model, analogy, theorem, etc. |

### Intent Layer

| Method | Description |
|--------|-------------|
| `commit(req)` | Create a goal, project, or milestone |
| `deliberate(req)` | Open decisions, add options/constraints, resolve decisions |
| `resolveDecision(decisionUid, optionUid, opts)` | Resolve with optional dated context and session/retrieval-trace linkage |

### Action Layer

| Method | Description |
|--------|-------------|
| `procedure(req)` | Build flows, add steps, affordances, and controls |
| `risk(req)` | Assess risk or retrieve existing assessments |

### Memory Layer

| Method | Description |
|--------|-------------|
| `session(req)` | Open a session, record traces, or close a session |
| `journal(label, props, options?)` | Record a journal entry linked to an optional session |
| `remember(text, options?)` | Cloud can return after text indexing while `searchable.vector_pending` is true. Set `async_embed: false` to wait for the vector. A stable `custom_id` makes retries an upsert |
| `forget(target, options?)` | Reversible removal by `{ uid }` or `{ custom_id }`; `dry_run` previews the affected edge uids |
| `setRememberInstructions(text, options?)` / `getRememberInstructions()` | Per-Space guidance for what agents should remember; surfaced on `remember()` and `retrieveContext()` |
| `distill(req)` | Create a Summary, Lesson, or governed Skill candidate with source provenance |
| `memoryConfig(req)` | Set/get preferences and memory policies |

`output_type: "skill"` requires caller-authored SKILL.md content and at
least one provenance field. It always creates a candidate for review:

```typescript
await graph.distill({
  label: "Recover a malformed import",
  output_type: "skill",
  work_uid: "work_import_42",
  props: {
    name: "recover-malformed-import",
    description: "Use after a spreadsheet import fails schema validation.",
    content: "# Recovery\n\nValidate headers, normalize dates, then retry.",
  },
});
```

### Agent Layer

| Method | Description |
|--------|-------------|
| `plan(req)` | Create tasks, plans, plan steps, update status |
| `governance(req)` | Create policies, set safety budgets, request/resolve approvals |
| `execution(req)` | Track execution lifecycle and register agents |

### Synthesis (Projects)

Scope a corpus to a `Project` (via `commit({ action: "project", ... })` then link documents with `PartOfProject`), then mine cross-document signals and generate synthesis articles.

| Method | Description |
|--------|-------------|
| `signals(projectUid, opts?)` | Mine cross-document structural signals for a project (entity bridges, claim hubs, theory gaps, concept clusters, analogies, dialectical pairs) |
| `runSynthesis(projectUid)` | Spawn an async synthesis job that turns top clusters into Article nodes; returns a `job_id` to poll via `getJob()` |

```typescript
const project = await graph.commit({ action: "project", label: "Q2 China strategy" });
// ...link documents to the project via PartOfProject edges...
const signals = await graph.signals(project.uid, { signals: "clustered_claim_hubs,dialectical_pairs" });
const { job_id } = await graph.runSynthesis(project.uid);
const job = await graph.getJob(job_id);
```

### Operational Ontology (Layer 7)

Define typed domain objects (Customer, Order, Contract…) as a semantic contract and either **bind them to a SQL database** or extract them from documents — fused onto one object. Connecting a database (credentials/sync) is done in the dashboard; the SDK proposes/reviews schemas, queries, and lists the generated agent read tools.

| Method | Description |
|--------|-------------|
| `proposeOntologySchema(req)` | Draft a schema from a description (+ optional sample docs); returns `{ schema_id, job_id }` |
| `activateOntologySchema(id)` / `getOntologySchema(id)` / `listOntologySchemas()` | Schema lifecycle |
| `createOntologySeriesBinding` / `syncOntologySeriesBinding` / `archiveOntologySeriesBinding` | Manage SQL-backed dense-measurement bindings |
| `listOntologyProposals(opts?)` / `approveOntologyProposal(id)` / `rejectOntologyProposal(id)` | Review extracted-object proposals |
| `queryOntology({ query, include_cognitive_context })` | Typed retrieval with the cognitive overlay fused in |
| `listOntologyTools()` | The generated read-tool manifest (`search_/get_/summarize_<obj>`) the MCP server renders |

```typescript
const { schema_id } = await graph.proposeOntologySchema({ description: "Clients, orders, contracts." });
await graph.activateOntologySchema(schema_id);
const { tools } = await graph.listOntologyTools();
const ctx = await graph.queryOntology({ query: "Which customers are a churn risk?", include_cognitive_context: true });
```

See the [Operational Ontology](https://mindgraph.cloud/docs/ontology) and [Connect a database](https://mindgraph.cloud/docs/connect) docs.

### CRUD

| Method | Description |
|--------|-------------|
| `getNode(uid)` | Get a node by UID |
| `addNode({ label, node_type?, props?, agent_id? })` | Add a generic node |
| `updateNode(uid, { label?, summary?, confidence?, salience? })` | Update node fields |
| `deleteNode(uid)` | Tombstone a node and all connected edges |
| `addLink({ from_uid, to_uid, edge_type, agent_id? })` | Add a typed edge |
| `getEdges({ from_uid?, to_uid? })` | Get edges by source or target |

### Search

| Method | Description |
|--------|-------------|
| `search(query, { node_type?, layer?, limit? })` | Full-text search |
| `hybridSearch(query, { k?, node_types?, layer?, explain? })` | BM25 + vector search with rank fusion; `explain: true` attaches per-leg contributions (`legs`: which legs surfaced each result, the within-leg rank the fusion used, and the leg's raw score) |
| `getMergeCandidates()` | Pending duplicate pairs recorded by the dedup pipeline, awaiting merge/dismiss |

### Traversal

| Method | Description |
|--------|-------------|
| `reasoningChain(uid, maxDepth?)` | Follow epistemic edges from a node |
| `neighborhood(uid, maxDepth?)` | Get all nodes within N hops |

### Ingestion & Retrieval

| Method | Description |
|--------|-------------|
| `ingestChunk(req)` | Ingest a single text chunk (sync): stores, embeds, and runs LLM extraction |
| `ingestDocument(req)` | Ingest a full document (async): chunks text, returns `job_id`, `document_uid`, `generation_id`, and `attempt_id` |
| `ingestSession(req)` | Ingest a session transcript (async): links to session, returns `job_id`, `document_uid`, `generation_id`, and `attempt_id`. With `idempotency_key`, a retry returns the first transcript instead of storing a second |
| `getDocumentStatus(uid, opts?)` | Read authoritative document readiness (`document-status.v1`: `lexical`, `vector`, `extraction`, `attempt_state`, `job_available`) |
| `waitForDocument(uid, opts?)` | Read-only bounded poll (`timeoutMs` in `[1, 300_000]`) until `until` (`"lexical" \| "vector" \| "extraction"`) is `"ready"`; pins `attemptId`, retries `409 status_changed` & `Retry-After`, throws typed errors (`DocumentSupersededError`, `ReadinessUnknownError`, `ReadinessNotRequestedError`, `DocumentIncompleteError`, `DocumentWaitTimeoutError`, `DocumentWaitCancelledError`) |
| `resumeDocument(uid, opts?)` | Resume an incomplete document ingestion (`reprocess: true` allows redoing completed passes whose pipeline digest changed) |
| `retrieveContext(req)` | Use `known_on` for a recorded-time read and `include_forage` to control graph foraging. Omit `chunk_limit` to use server defaults on text reads or set it to zero to exclude source passages |
| `getJob(id)` | Get in-memory async job status and progress |
| `clearGraph()` | Synchronously clear a standalone graph |
| `startGraphClear(options)` | Start an irreversible Cloud clear with an owner JWT, the expected organization ID and explicit acknowledgement. Returns a job receipt |
| `getGraphClear(expected?)` | Read the latest Cloud clear receipt. Pass the original job to verify both its ID and organization |

#### Waiting for document readiness (`document-status.v1`)

```ts
const receipt = await graph.ingestDocument({
  content: fullText,
  title: "Q4 Architecture Review",
});

// Pins attemptId so a replacement attempt raises DocumentSupersededError rather than resolving silently.
const status = await graph.waitForDocument(receipt.document_uid, {
  attemptId: receipt.attempt_id ?? undefined,
  until: "extraction",
  timeoutMs: 60_000,
});
console.log(status.readiness); // { lexical: "ready", vector: "ready", extraction: "ready" }
```

### Lifecycle Shortcuts

| Method | Description |
|--------|-------------|
| `tombstone(uid, reason?, agentId?)` | Soft-delete a node |
| `restore(uid, agentId?)` | Restore a tombstoned node |

### Cross-cutting

| Method | Description |
|--------|-------------|
| `retrieve(req)` | Returns an object for `forage` and `curation_counts` and a list for all other actions |
| `forage(query, options?)` | Find evidence across connected topics and inspect the search stop reason |
| `paretoPaths(uid, options?)` | Find paths balancing uncertainty, staleness and hub dilution |
| `atmsSupport(uid, options?)` | Find minimal sets of assumptions that support a conclusion |
| `detectCycles(uid, options?)` | Report cycles among related nodes |
| `thematicHighways(uid, options?)` | Find nearby themes in the upper layers of the vector index |
| `navigate(req)` | Search, open, follow and check graph items by handle |
| `traverse(req)` | Budgeted min-cost traversal; `depth` is the selected witness hop count |
| `evolve(req)` | Update, correct, retract or restore a node, undo a correction, inspect history, or promote a node into a Space |

### Write readiness and Cloud clear receipts

On direct `remember()` calls, check `bands_evaluated` before interpreting an empty
`near_duplicates` list. A background embedding can skip the semantic check.
The versioned `memory()` API still waits for vector indexing.

A Cloud clear requires `expected_org_id` and `acknowledge_irreversible` set to
`true`. The client checks for receipt support before submitting once.
After an interrupted connection, use `getGraphClear()` to inspect the latest job.
A failed or interrupted job can have removed data. Check the receipt and graph
state before taking further action. The SDK never retries the clear automatically.

### Health & Stats

| Method | Description |
|--------|-------------|
| `health()` | Health check |
| `stats()` | Graph-wide statistics |

> Account sign-up, login, and API key management live in the [MindGraph dashboard](https://mindgraph.cloud/dashboard) — not the SDK. Get your API key there, then pass it to the `MindGraph` constructor.

## Examples

See [`examples/`](examples/) for runnable demos, including a [research continuity](examples/research-continuity.ts) scenario showing cross-session memory retrieval.

## Error Handling

All methods throw `MindGraphError` on HTTP errors:

```typescript
import { MindGraphError } from "mindgraph";

try {
  await graph.getNode("nonexistent");
} catch (err) {
  if (err instanceof MindGraphError) {
    console.error(err.status, err.body);
  }
}
```

## License

MIT

### Retry and engine-error contract

HTTP 503 retries are bounded and apply only to reviewed reads (including selected
POST query actions) and keyed `/agent/plan` work operations: `claim_task`,
`heartbeat`, `start_iteration`, `checkpoint_iteration`, `block_task`,
`complete_task`, and `abandon_iteration`. These work operations atomically store
their mutation and idempotency receipt. A nonempty `idempotency_key` must stay
unchanged across attempts. Other writes are not retried automatically; supplying
a key or telemetry request ID on an unsupported route does not change that.

`MindGraphError` preserves the response `status` and `body` and exposes optional
`code` and `retriable` fields. Explicit `retriable: false` always stops retries,
including admission failures and index maintenance. Memory limits, timeouts,
and cancellation remain failures; they do not become empty search results.
Older responses without retry guidance retain retries only for the reviewed
operations above. Each delay, including fallback backoff, is capped at 10 seconds.
Network exceptions and other HTTP statuses are not automatically retried.
