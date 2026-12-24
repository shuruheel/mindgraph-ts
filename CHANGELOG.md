# Changelog

## Unreleased

### Changed

- `batch()` types `weight`, `confidence` and `props` on links, and `summary`, `confidence` and `salience` on items. Earlier servers ignored the weight and confidence of a batch link, and stored 0.5 and 1.
- The matching server also answers 400 to a batch field it does not know, such as `valid_from` or `space_uid`, which earlier servers ignored.

## 0.23.0 (2026-12-17)

Route requests through your own `fetch`, write a document into a Space, and find documents by where they came from.

### Added

- `fetch` in the client config routes every request through a function you supply, such as an adapter over Obsidian's `requestUrl`. The global `fetch` stays the default.
- `ingestDocument()` accepts `space_uid`: the Space the document and everything extracted from it are written to. Omitted, it is the organization's shared space, as before. The server refuses Layer 7 options and a Project in another Space outside the shared space.
- `listDocuments({ source_uri_prefix })` lists live documents whose `source_uri` starts with a prefix, such as one vault or one folder. Page with `offset` while `has_more`.
- `getNodeProvenance(uid)` returns where a node came from: each source document, its passage and the quoted text.
- Navigation results type the optional support `assessment` (grouped witnesses, cycle diagnostics), and cited records can carry `version_as_of`. Servers without them still parse.

## 0.22.0 (2026-12-12)

Search connected evidence with `forage("release criteria")` and inspect the returned items and stop reason. Four traversal helpers explain how evidence connects. Direct Cloud writes can return while the vector is pending. Set `async_embed: false` on `remember()` when the next operation needs vector search.

### Added

- `paretoPaths()`, `atmsSupport()`, `detectCycles()` and `thematicHighways()` expose read-only graph analyses. `include_forage` controls the additional search in context retrieval.
- `startGraphClear()` and `getGraphClear()` start and inspect owner-confirmed Cloud clears. The client checks for job support first and sends the write once.
- New types describe exhibits, depictions, callouts and causal links.
- TypeScript requests cover all 133 actions on the 17 dispatching routes in the cognitive API schema. This includes duplicate resolution, Space provisioning, task lease release, governance status, corrections and retractions. Server permissions still apply.
- Navigation items can report invalidation and statement dates. Forget responses can include counts of source passages kept and withheld.

### Changed

- Direct `remember()` responses can report `searchable.vector_pending` and `bands_evaluated`. When the semantic check is skipped, an empty `near_duplicates` list cannot rule out semantic duplicates. The `memory()` facade still waits for indexing.
- Forget receipts can include `aliases_kept`. The error codes `already_forgotten` (404) and `merged` (409) distinguish two reasons a memory cannot be forgotten.

### API and compatibility

- **BREAKING (API)** The result type of `retrieve(req)` now depends on the action. Narrow a dynamic action before calling or check `Array.isArray(result)` before iterating. Use a type alias or intersection when extending `EvolveRequest` or `MemoryConfigRequest`. Supply exactly one of `version` and `known_on` for snapshots. Use `as_known_on` to guard supported mutations in historical views.
- `clearGraph()` keeps its standalone behavior. Cloud background clears require an owner JWT and explicit confirmation. A failed job can include partial removal counts. Inspect the receipt after a lost response before making another decision.

## 0.21.0 (2026-11-24)

Adds `navigate()` for `POST /navigate`: an agent reads the graph by handles, one move at a time (recursive navigation, batch A4). Needs a server with `/navigate` (mindgraph-rs #266, #271, #273); older servers answer 404.

### Added

- **`MindGraph.navigate(req)` (`#28`).** The moves `search`, `open`, `around`,
  `follow`, `walk`, `lookup`, `more` and `check` return a `NavigateResult`
  (`move`, `state`, `items` with `handle`, `reached` and `standing`, `next`,
  a `token` for `more`, and the rendered `text`). `context` returns the
  `/retrieve/context` response, which gains a typed `working_set` block; send
  its `working_set.token` on the session's next call. Overloads pick the
  response type from `action`. Every move is a read, so `/navigate` joins the
  read POSTs that retry on 503.
- **`check` results.** `navigate({ action: "check", handles })` returns a
  `NavigateCheckResult`: per item, `support` (`verdict` of `stands`,
  `weakened`, `withdrawn`, `no_support_recorded` or `undetermined`, the
  surviving `chains`, `hop_limit_reached`, `more_chains`) and `head` (`current`,
  `superseded` with the current `heads`, `cycle` or `undetermined`).
- **`linked` on items.** How many items `follow` would list one step out.
  Absent for entities and inside a Project scope or under a classification
  ceiling.

## 0.20.0 (2026-11-22)

Adds **EA7 Use 2** weighted epistemic support chains and alternative-proof survival (`POST /traverse` `action: "epistemic_support"`), exported TypeScript response types, and read-only retry classification.

### Added

- **Epistemic support chains & survival status (`EA7` Use 2, `#26`).** Added
  `"epistemic_support"` to `TraverseRequest.action` and read-only
  `READ_ACTIONS["/traverse"]`, exported `SupportSurvivalStatus`,
  `EpistemicSupportChain`, `EpistemicSupportResponse`, and `ScoredPath`, and
  added `MindGraph.epistemicSupport(uid, { k?, max_hops? })` exposing ranked
  multi-hop justification chains and survival status (`supported`, `unbacked`,
  `partially_invalidated`, `unsupported_invalidated`) with explicit
  `ranking_triage_not_bayesian_posterior` score semantics.

## 0.19.0 (2026-11-22)

Adds Document Readiness Lifecycle (`document-status.v1`) inspection and bounded wait helpers (`getDocumentStatus`, `waitForDocument`), typed readiness errors, additive `generation_id`/`attempt_id` receipts, and `resumeDocument` `reprocess` support.

### Added

- **Document Readiness Lifecycle (`document-status.v1`, RL4 & RL5).** Added
  `getDocumentStatus(documentUid, opts?)` and `waitForDocument(documentUid, opts?)`
  with attempt pinning, `attempt_state`-only active/terminal classification,
  transparent `409 status_changed` retry, RFC 9110 `Retry-After` clamping to
  deadline, synchronous `ValidationError` bounds checks (`timeoutMs` in
  `[1, 300_000]`), typed errors (`ValidationError`, `ReadinessUnknownError`,
  `DocumentSupersededError`, `ReadinessNotRequestedError`,
  `DocumentIncompleteError`, `DocumentWaitTimeoutError`,
  `DocumentWaitCancelledError`), additive `generation_id`/`attempt_id` receipt
  typings on `IngestDocumentResponse` and `ResumeDocumentResponse`, optional
  `reprocess` on `resumeDocument`, and README contract examples.

## 0.18.0

### Memory API v1

- Add typed immutable Space-bound clients for remember, context, forget, list, and profile, capability discovery, scoped response validation, and read-only retry classification. Requires a server advertising `memory.v1`; unsupported servers fail explicitly without legacy fallback. Existing APIs remain available.


### Added

- **`known_on` on `retrieveContext`.** A UTC date or date-time: the read answers
  from what had been recorded by that moment, of what is still kept. The
  response carries a `known_on` block (the echoed date, `changed_since`,
  `expansion`, `pool_short`). Needs a server with the read enabled. A server
  that predates the field ignores it, so the client throws `known_on_ignored`
  when the echo is missing instead of returning today's answer under a past
  date.
- **`idempotency_key` on `ingestSession`.** A request whose key already
  produced a transcript returns that Document with `deduplicated: true` and an
  empty `job_id`, so a retry after a timeout does not store the transcript
  twice. Needs a server with mindgraph-rs#145; an older server ignores the key.
  The client still never retries this call on its own.

## 0.17.0 (2026-11-10)

`retrieveContext` catches up with the server: point-in-time recall, a
token-budgeted text rendering, and the rerank and intent options. Everything
here is additive. The new options need MindGraph Cloud or `mindgraph-server`
1.14 or later; an older server ignores fields it does not know.

### Added

- **Point-in-time recall on `retrieveContext`.** `as_of` answers with what had
  been stated by a date; `occurred_from` / `occurred_to` restrict results to an
  occurrence window. The response carries a `time_filter` block with the echoed
  filter and what it excluded.
- **Text rendering with a token budget.** `format: "text"` adds `context_text`,
  `used_tokens`, `truncated` and `omitted` to the response, bounded by
  `max_tokens` (minimum 256, default 8000). `sort: "chronological"` orders
  `graph.nodes` by date, and `retrieval_mode: "exhaustive"` widens retrieval
  for list and count questions.
- **Rerank and intent.** `rerank: true` applies the question-aware rerank to
  graph-expansion candidates. `intent` (up to 2,000 characters) tells the
  reranker what the caller is doing; it is never used as a search term and
  never stored.
- **More `retrieveContext` options:** `explain` (per-leg contributions on
  direct nodes, unscoped callers only), `include_ledger`, `article_char_limit`,
  `article_min_similarity` and `ontology` (`{ mode, schema_id }`).
- **Response fields:** `now`, `conflicts` (unresolved contradiction pairs among
  the returned nodes), `retrieval_mode` and `retrieval_mode_source`.
- **`retrieve`:** the `merge_candidates` and `curation_counts` actions, and the
  `include_ledger` and `source` request fields, are now in the types.
- **Job and ontology failure details.** `Job.error_details` and an ontology
  proposal's `applied_error_details` carry the server's typed error (`code`,
  `status`, `retriable`), and `Job.status` includes `completed_with_errors`.

### Changed

- **`as_of` means statement time.** On server 1.14+ a node is admitted when one
  of its source documents was stated on or before the date; its own fact dates
  no longer exclude it. Use `occurred_from` / `occurred_to` for a fact-time
  window. `time_filter.axis` says which applied.
- Publishing uses npm trusted publishing (OIDC) with provenance.

## 0.16.0 (2026-10-02)

The small-text memory fast path, a per-request deadline, and a reviewed retry
policy. Requires MindGraph Cloud or `mindgraph-server` 1.14.0 for the new
`/memory/remember` and `/memory/forget` routes; every other method is unchanged.

### Added

- `remember(text, options)` → `POST /memory/remember`: a synchronous write that is
  BM25- and vector-searchable when the promise resolves (`searchable.bm25` /
  `searchable.vector` report readiness honestly). A stable `custom_id` makes
  re-sends an upsert of the same node (`action: "updated" | "unchanged"`) instead
  of a duplicate; without one, an exact duplicate is reused unless
  `on_near_duplicate: "create"`. New types `RememberOptions`, `RememberRequest`,
  `RememberResponse`.
- `forget({ uid } | { custom_id }, options)` → `POST /memory/forget`: reversible
  removal (tombstone plus connected edges); `dry_run: true` previews the affected
  `edge_uids`, and the response names the undo path (`restore` + `restore_edge`).
  New types `ForgetTarget`, `ForgetOptions`, `ForgetRequest`, `ForgetResponse`.
- `setRememberInstructions(text, options)` / `getRememberInstructions()` on
  `/memory/config`: per-Space operator guidance that is returned on every
  `remember()` response and at the top level of `retrieveContext()`.
  `MemoryConfigRequest` gains the two actions plus `space_uid` and `text`.
- `MindGraphConfig.timeoutMs`: an optional per-attempt deadline. When set, a hung
  request rejects with `MindGraphError { code: "timeout", status: 0,
  retriable: false }`. Unset keeps the previous behaviour (no `AbortSignal`).
- `SessionRequest.idempotency_key`: the server-side replay key `/memory/session`
  already honours, so a host's operation id makes a replayed trace byte-identical.

### Changed

- Retries follow the server's guidance. A 503 is retried only for reviewed
  read requests and the keyed work operations (`claim_task`, `heartbeat`,
  `start_iteration`, `checkpoint_iteration`, `block_task`, `complete_task`,
  `abandon_iteration`), never for other writes; an explicit `retriable: false`
  in the error body always stops retries. Eligibility is decided on the
  serialized request body, so a caller `toJSON` hook cannot widen it.
  `MindGraphError` exposes the server's `code` and `retriable` fields. The policy
  is kept in step with the Python SDK.

### Fixed

- `reasoningChain()` and `neighborhood()` now normalize the server's
  serde-tagged custom node/edge forms (`{Custom: "TYPE"}`) to the plain
  `PathStep.node_type` and `edge_type` strings promised by the SDK type.
  Generic `traverse()` remains a raw `unknown` response for callers that need
  wire-level data.

## 0.15.1 (2026-08-19)

Patch release for the authored ontology-object contract used by the investment
deal-flow workflow. These methods require the corresponding MindGraph Cloud
ontology mutation and weighted-scorecard endpoints; existing methods remain
backward compatible.

### Added

- `updateDomainObject(uid, request)` for schema-validated authored updates with
  optimistic concurrency, explicit unset semantics, and an audit reason.
- Typed `investment_dealflow` schema proposals and deterministic
  `weighted_scorecard` structured aggregates.
- Public request/response types for authored domain-object creation and updates.

### Changed

- Authored create responses use the shared `DomainObjectMutationResponse` type,
  and schema identity remains enforced even when the same-name duplicate guard
  is explicitly bypassed.

## 0.15.0 (2026-08-17)

This release exposes the dense time-series and governed skill-capture surfaces
now available in MindGraph Cloud. The new methods require a server that
implements `/reality/series`, ontology Series bindings, and
`output_type="skill"` on `/memory/distill`; existing methods remain
backward compatible.

### Added

- **Typed time series.** `series()` plus convenience methods for create,
  append, keyset-window, aggregate, latest, list-for-entity, batch-latest,
  batch-aggregate, and delete actions. Response types preserve period labels,
  source references, cached statistics, and explicit empty-Series semantics.
- **Series-aware context and ontology bindings.** Retrieval results can carry
  bounded Series annotations, including equivalent `same_metric_as` sources.
  Schema clients can create, synchronize, inspect, and archive SQL-backed
  Series bindings.
- **Governed skill distillation.** `distill()` now has a discriminated
  `output_type: "skill"` request with typed name, trigger description,
  SKILL.md content, and optional license. The call creates a review candidate;
  it does not publish a skill.

### Changed

- 503 retries honor a positive `Retry-After` delta-seconds header (capped at
  10 s), falling back to the existing exponential backoff when absent. Client
  prerequisite for MindGraph Cloud's tenant-pool admission control — this
  change must be published before that server feature deploys.

## 0.14.0 (2026-07-29)

The coding-agent work substrate. **Compatibility**: the new work composites and
identity actions require a server with the coding-agent work surface (newer
than mindgraph 1.10.0 — at publish time available in a local build of
`mindgraph-server` from main; MindGraph Cloud gains it with the next server
deploy). Everything else works against server >= 1.10.0. Publish this package
before `mindgraph-mcp` 0.14.0 (it calls `memorySync`).

### Added

- **Durable-work composites** on `plan()`: `resume_work` (deterministic bounded
  work brief), `claim_task` / `heartbeat` (fenced leases), `start_iteration` /
  `checkpoint_iteration` / `block_task` / `complete_task` / `abandon_iteration`
  (idempotent material attempts), with the fencing fields `expected_version`,
  `lease_epoch`, `idempotency_key`, and `execution_uid` forwarded on every
  composite.
- **External identity** on `entity()`: `identity: {namespace, key_version, key}`
  + `identity_space_uid` for atomic find-or-create by canonical key, and the
  `resolve_identity` action.
- **`memorySync(req)`** — the memory-file sync surface (scan/begin/record/
  finalize bookkeeping used by `mindgraph-mcp`'s `mindgraph_sync`).

## 0.13.0 (2026-07-23)

Requires server >= 1.10.0 for everything below. This release is the compatibility
gate for `mindgraph-mcp` 0.13.0, which dispatches the generated ontology tools
through these methods — publish this package first.

### Added

- **Structured ontology queries.** `queryDomainStructured(req)` →
  `POST /ontology/query/structured` asks a validated, typed question of a Layer 7
  schema — predicate filters, one- and two-leg traversal, and bounded exact counts
  and aggregates — instead of ranking text. The response carries explicit coverage
  metadata, so a partial answer reports itself as partial rather than reading as
  complete. New types: `StructuredOntologyQueryRequest`,
  `StructuredOntologyQueryResponse`, `OntologyQueryPredicate`, and
  `OntologyPredicateOperator` (`eq`/`neq`/`in`/`contains`, validated against the
  field's declared type).
- `queryRelatedDomainObjects(req)` (`RelatedDomainObjectsRequest`) — typed
  neighbours of a domain object along a named relation, scoped to the caller's
  grants.
- `getDomainObject(...)` — fetch a single domain object by identity.
- `OntologyToolDescriptor` — the descriptor shape MCP clients read to generate
  schema-qualified tools. Tool names always carry stable schema and relation
  identity, so names cannot collide across schemas that reuse vocabulary.
- **Project scope on corpus calls.** `search`, `hybridSearch`, `ingestDocument`,
  and `retrieveContext` accept `project_uid`, confining the call to one project's
  admitted sources.

### Changed

- Ontology query wire types were corrected against the server contract: field
  types and nullability now match what `/ontology/query/structured` actually
  returns, and the offline contract suite asserts the wire names so a rename goes
  red in CI rather than surfacing as a runtime `undefined`.

## 0.12.0 (2026-07-18)

### Added

- `RetrieveContextRequest.graph_expansion_limit` / `graph_max_depth`, plus
  retrieval-path metadata on graph-expanded response nodes.
- `TraverseRequest.exclude_edge_types`, `include_provenance`, and `max_nodes`.
- `MergeCandidate.node_a_truth_status` / `node_b_truth_status` (server >= 1.9):
  per-side Claim truth status so curation UIs can flag a refuted side before a
  merge.

### Changed

- `resolveDecision` against server >= 1.9 is replace-semantics: re-resolving
  tombstones the prior `DecidedOn` edge (exactly one live canonical edge) and
  the response reports `replaced_decided_on`; invalid decision/option/context
  UIDs are rejected up front. The offline contract suite now asserts the
  resolve/distill wire names (`informs_uid`, `as_of_date`, `session_id`,
  `retrieval_trace_id`, `output_type`), so a rename goes red in CI.

- `PathStep.depth`, `parent_uid`, `path_cost`, and `path_confidence` now describe
  the selected min-cost witness path (server >= 1.9.0), not first-discovery BFS.
- Sparse graph expansion backfills unused slots from the unchanged direct
  ranking; node filters are applied before traversal admission.

## 0.11.0 (2026-07-07)

### Added

- Ingest requests carry conversation + ontology metadata: `ontology_schema_id`
  on document/session/chunk, and `participants` (new `Participant` type),
  `occurred_at`, `context` on document/session.
- `createDomainObject(req)` → `POST /v1/ontology/objects` (auto-approved manual
  object create; 409 on duplicate unless `allow_duplicate`).
- `ontologyStats(schemaId, sample?)` → `GET /ontology/stats` (per-type field
  fill rates + `near_empty` flags + identity collisions).
- `RetrieveRequest.include_sources`: annotate each result's `node` with
  `source_documents` (`uid`, `title`, `ingested_by_name?`, `occurred_at?`).

### Changed

- **BREAKING (type-only): `SearchResult` corrected to `{ node, score, legs? }`.**
  The previous flat `{ uid, label, summary, node_type, score }` never matched
  the `/retrieve` wire shape. Read fields off `.node` (e.g. `.node.uid`); with
  `include_sources`, `.node.source_documents` carries provenance. No runtime
  change — only the compile-time shape.
- `linkDomainObjects` now resolves (`POST /ontology/relation` is registered
  server-side; it previously 404'd).

## 0.10.0 (2026-07-04)

### Added

- `ClaimProps` interface: the valid-time window (`valid_from`/`valid_until`),
  the contradiction operands (`polarity`/`modality`/`quantification`,
  `subject`/`predicate`/`object`), and the server-computed `canonical_key`
  (server >= mindgraph 1.7.0).
- Retrieve-context graph nodes typed with `superseded`/`superseded_by`,
  `currently_valid`, and the as-of variant `valid_at_time`;
  `RetrieveContextRequest.valid_at` (ISO date) selects the as-of reference.
- `exportProvenance(documentUid)` - document-scoped PROV-O / CiTO /
  W3C Web Annotation JSON-LD (`GET /export/prov`).
- `schemaFillStats({sample?, layer?})` - per-type live counts + sampled
  per-field fill rates (`GET /stats/schema-fill`).
- `traverse` action `"top_k_paths"` with `k`/`max_hops`/`max_cost` request
  fields and the `ScoredPath` result type - the true k-cheapest min-plus
  paths (engine `min_cost_k`), unlike `PathStep`'s first-discovery scores.


## 0.9.0 (2026-07-03)

### Added

- `PathStep.path_cost` / `PathStep.path_confidence` (optional; server ≥ mindgraph
  1.6.0): min-plus cost (Σ −ln(edge weight)) and product of edge confidences of
  the returned BFS traversal path — a ranking signal for traverse results; they
  score the path returned, not the best possible path.

### Fixed

- `PathStep.uid` → `node_uid`. The server has always serialized `node_uid`; the
  declared type was wrong, so reads of `.uid` returned `undefined` at runtime.
  Type-level breaking, runtime-aligned.

## 0.8.0 (2026-06-29)

### Added

- **Citation provenance on retrieval.** `RetrieveContextResponse` graph nodes now
  carry `source_chunks` (`SourceChunk[]`): per source chunk, `char_start`/`char_end`
  (UTF-8 byte offsets), `page_start`/`page_end`, the matched `quote`, and a structured
  `anchor` (`TextSelector`). New exported types `SourceChunk` and `TextSelector`.
- **Belief stance.** Claim nodes may carry `believed_by` (`BelievedBy[]`): the
  per-agent assertion stance (`agent_uid`, `agent_label`, `confidence`). New exported
  type `BelievedBy`.
- **Document ingestion** gains optional `page_offsets` (`PageOffset[]`), `page_count`,
  `mime_type`, and `force_reingest`; `IngestDocumentResponse` gains `deduplicated`
  (identical content reuses the existing Document). New exported type `PageOffset`
  (`char_start` is a UTF-8 **byte** offset).
- `backfillAnchors()` — kick off the `/backfill/anchors` job (populate
  `ExtractedFrom.location` selectors for pre-existing edges). Server ≥ 1.5.0.

## 0.7.0 (2026-06-14)

### Added

- `RetrieveRequest.action` gains `"preferences"`: returns the user's
  stated/learned preferences (server ≥ 1.4.0). With a `query`, topic-relevant
  preferences via the semantic leg; without one, all preferences by salience.
  Either way the result is a `SearchResult[]`. Use it for advice/recommendation
  requests so answers reflect what the user likes.
- `RetrieveRequest.created_after` / `created_before` (unix seconds) for the
  `"recent"` action — an ingestion-time window.

(Changelog note: 0.5.0–0.6.1 were published without changelog entries; this
file resumes at 0.7.0.)

## 0.4.1 (2026-04-16)

### Docs

- README: correct `addClaim` / `addEvidence` / `addObservation` signatures and `findOrCreateEntity` parameter name to match `src/client.ts`.
- README: remove Management (Cloud only) section — those methods were never part of the SDK. Account sign-up, login, and API key management live in the [MindGraph dashboard](https://mindgraph.cloud/dashboard).

No code changes in this release.

## 0.4.0 (2026-04-16)

### Synthesis (Projects)

Scoped-corpus synthesis: mine cross-document signals for a `Project` and turn top idea clusters into Article nodes via a background job.

- `signals(projectUid, opts?)` — `GET /synthesis/signals/{project_uid}`. Returns entity bridges, claim hubs, ranked/clustered claim hubs, theory support gaps, concept clusters, analogy candidates, and dialectical pairs. Filterable by signal subset and target node types.
- `runSynthesis(projectUid)` — `POST /synthesis/run/{project_uid}`. Spawns a background synthesis job and returns `{ job_id }`; poll with `getJob()`.

### New Types

`SignalsQuery`, `SignalsResponse`, `SynthesisJobResponse`, `DocumentRef`, `EntityBridge`, `ClaimHub`, `RankedClaimHub`, `ClusteredClaimHub`, `ClusterClaimSample`, `EpistemicCounts`, `TheorySupportGap`, `ConceptCluster`, `AnalogyCandidate`, `DialecticalPair`.

## 0.2.0 (2026-03-30)

### New Entity Types

The Reality layer now has first-class node types instead of a single generic `Entity`:

- **Person** — Named individuals (`findOrCreatePerson`)
- **Organization** — Companies, nonprofits, government bodies (`findOrCreateOrganization`)
- **Nation** — Countries and sovereign states (`findOrCreateNation`)
- **Event** — Named occurrences (`findOrCreateEvent`)
- **Place** — Geographic locations (`findOrCreatePlace`)
- **Concept** — Topics, subjects, defined terms (`findOrCreateConcept`)
- **Entity** — Retained as fallback for technology, product, and other types

### New Convenience Methods

- `findOrCreatePerson(label, props?, agentId?)`
- `findOrCreateOrganization(label, props?, agentId?)`
- `findOrCreateNation(label, props?, agentId?)`
- `findOrCreateEvent(label, props?, agentId?)`
- `findOrCreatePlace(label, props?, agentId?)`
- `findOrCreateConcept(label, props?, agentId?)`
- `addClaim(label, content, confidence?, agentId?)`
- `addEvidence(label, description, agentId?)`
- `addObservation(label, description, agentId?)`

### New Edge Types (18)

**Structural:** MEMBER_OF, LEADER_OF, FOUNDED_BY, BASED_IN, CITIZEN_OF, LOCATED_IN, OCCURRED_AT, PARTICIPATED_IN

**Stance:** ALLIED_WITH, RIVAL_OF, REPORTS_TO, ENDORSES, CRITICIZES

**Concept/Influence:** RELATED_TO, EXPERT_IN, OPERATES_IN, STRENGTHENS, CHALLENGES

### New Type Exports

`PersonProps`, `OrganizationProps`, `NationProps`, `EventProps`, `PlaceProps`

### Breaking Changes

- `findOrCreateEntity` with `entity_type: "person"` now returns `node_type: "Person"` instead of `"Entity"`. Code that filters on `node_type === "Entity"` for people/organizations should update to use `node_type === "Person"` etc.
- `findOrCreateEntity` still works and is backward-compatible — it routes to the correct type internally.

## 0.1.9 and earlier

Initial release with core CRUD, cognitive endpoints, entity resolution, decision management, and journal support.
