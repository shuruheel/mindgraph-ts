// ---- Core types ----

export interface GraphNode {
  uid: string;
  label: string;
  summary: string;
  node_type: string;
  layer: string;
  confidence: number;
  salience: number;
  props: Record<string, unknown>;
  created_at: number;
  updated_at: number;
  tombstone_at: number | null;
}

export interface GraphEdge {
  uid: string;
  from_uid: string;
  to_uid: string;
  edge_type: string;
  layer: string;
  weight: number;
  props: Record<string, unknown>;
  created_at: number;
  updated_at: number;
  tombstone_at: number | null;
}

/**
 * A `/retrieve` (text/semantic/hybrid) result. BREAKING (D3): the wire shape is
 * `{node, score, legs?}` — the previous flat `{uid, label, summary, node_type,
 * score}` never matched the server. Read fields off `.node` (e.g. `.node.uid`).
 * With `include_sources: true`, `.node.source_documents` carries provenance.
 */
export interface SearchResult {
  node: GraphNode & {
    source_documents?: Array<{
      uid: string;
      title: string;
      ingested_by_name?: string;
      occurred_at?: string;
    }>;
  };
  score: number;
  /** Present only when the hybrid search ran with `explain: true`. */
  legs?: LegContribution[];
}

/**
 * One retrieval leg's contribution to a fused hybrid result — the
 * "why retrieved" detail. The fused score reconstructs exactly as
 * `Σ 1/(60 + rank)` over a result's legs.
 */
export interface LegContribution {
  /** Which leg surfaced the result: `"fts"` (keyword/BM25) or `"vec"` (vector). */
  leg: string;
  /** 1-based within-leg rank the fusion used. */
  rank: number;
  /**
   * The leg's raw score (BM25 relevance for `fts`, cosine similarity for
   * `vec`). Not comparable across legs — RRF fuses by rank, not score.
   */
  score: number;
}

/** A suspected duplicate pair awaiting human review (pending PossibleDuplicate edge). */
export interface MergeCandidate {
  edge_uid: string;
  node_a_uid: string;
  node_a_label: string;
  node_a_summary: string;
  node_b_uid: string;
  node_b_label: string;
  node_b_summary: string;
  node_type: string;
  /** Similarity score that triggered the candidate (e.g. cosine), if known. */
  similarity: number | null;
  /** How the candidate was found: "exact" | "fuzzy" | "semantic" | "llm". */
  method: string | null;
  /**
   * Normalized `truth_status` of each side (Claims), so curation UIs can
   * warn before merging a refuted claim. Absent on servers older than the
   * hardening batch.
   */
  node_a_truth_status?: string | null;
  node_b_truth_status?: string | null;
}

/** A derived statement awaiting review after a load-bearing premise changed. */
export interface StaleDerivation {
  invalidation_uid: string;
  invalidator_uid: string;
  invalidator_label: string;
  node_uid: string;
  node_label: string;
  node_summary: string;
  node_type: string;
  reason: string | null;
  invalidated_at: string | null;
}

/** A `/retrieve` hybrid result: the full node plus the fused RRF score. */
export interface HybridSearchResult {
  node: GraphNode;
  score: number;
  /** Per-leg contributions; present only when the request set `explain: true`. */
  legs?: LegContribution[];
}

export interface SearchChunk {
  chunk_uid: string;
  content: string;
  document_uid: string | null;
  document_title: string | null;
  chunk_index: number | null;
}

export interface EnrichedSearchResponse {
  results: SearchResult[];
  edges: GraphEdge[];
  chunks: SearchChunk[];
}

export interface PathStep {
  node_uid: string;
  label: string;
  /** Plain semantic node type; typed shortcuts unwrap `{Custom: "TYPE"}`. */
  node_type: string;
  /** Plain semantic relation name. Typed traversal shortcuts normalize the
   * server's externally tagged `{Custom: "NAME"}` wire form to this string. */
  edge_type: string | null;
  depth: number;
  parent_uid: string | null;
  /** Min-plus cost of the selected cheapest path from the start node
   * (sum of -ln(weight), weights clamped to (1e-9, 1]). */
  path_cost?: number;
  /** Product of edge confidences along the selected min-cost path (clamped to
   * (1e-9, 1]); a ranking signal, not a calibrated probability. 1 at the
   * start node. */
  path_confidence?: number;
}

// ---- Reality layer prop types ----

export interface PersonProps {
  canonical_name: string;
  description?: string;
  birth_date?: string;
  death_date?: string;
  nationality?: string;
  occupation?: string;
  identifiers?: Record<string, string>;
  attributes?: Record<string, unknown>;
}

export interface OrganizationProps {
  canonical_name: string;
  description?: string;
  org_type: string;
  founded_date?: string;
  dissolved_date?: string;
  headquarters?: string;
  sector?: string;
  identifiers?: Record<string, string>;
  attributes?: Record<string, unknown>;
}

export interface NationProps {
  canonical_name: string;
  description?: string;
  iso_code?: string;
  capital?: string;
  government_type?: string;
  region?: string;
  identifiers?: Record<string, string>;
  attributes?: Record<string, unknown>;
}

export interface EventProps {
  canonical_name: string;
  description?: string;
  event_type: string;
  event_date?: string;
  end_date?: string;
  location?: string;
  identifiers?: Record<string, string>;
  attributes?: Record<string, unknown>;
}

export interface PlaceProps {
  canonical_name: string;
  description?: string;
  place_type: string;
  coordinates?: { lat: number; lon: number };
  parent_location?: string;
  identifiers?: Record<string, string>;
  attributes?: Record<string, unknown>;
}

export interface FiscalYearEnd {
  month: number;
  day: number;
}

export interface SeriesProps {
  name: string;
  description: string;
  unit?: string | null;
  temporality: "instant" | "period";
  period_unit?: "year" | "quarter" | "month" | "week" | "day" | null;
  fiscal_year_end: FiscalYearEnd;
  value_kind: string;
  default_source_uid?: string | null;
  origin: "ingest" | "connector";
  binding_uid?: string | null;
  binding_name?: string | null;
  n_points: number;
  min_t?: number | null;
  max_t?: number | null;
  latest_t?: number | null;
  latest_value?: number | null;
  latest_period_label?: string | null;
}

export type SeriesNode = Omit<GraphNode, "props"> & { props: SeriesProps };

/** Allowed `ExhibitProps.exhibit_kind` values enforced at ingestion and node validation (`D-X8`). */
export type ExhibitKind =
  | "figure"
  | "chart"
  | "diagram"
  | "image"
  | "schematic"
  | "slide"
  | "table";

/**
 * Multimodal still-image or structured tabular exhibit extracted from a Document (`D-X8`).
 *
 * Binary image/PDF bytes never live in graph storage (`I6`); `asset_key`, `thumbnail_key`,
 * `sha256`, and `source_withheld` are server-owned custody fields.
 */
export interface ExhibitProps {
  /** Exhibit modality kind (defaults to `"figure"` on the server when omitted). */
  exhibit_kind?: ExhibitKind;
  label_in_doc?: string | null;
  caption?: string | null;
  /** Concise textual description of the exhibit (defaults to `""` on the server when omitted). */
  visual_summary?: string;
  ocr_text?: string | null;
  /** Server-owned out-of-band object storage key for the exhibit asset. */
  asset_key?: string | null;
  /** Server-owned out-of-band object storage key for the exhibit thumbnail. */
  thumbnail_key?: string | null;
  /** Server-owned SHA-256 digest of the stored asset bytes. */
  sha256?: string | null;
  /** Server-owned reason when the underlying source asset was withheld. */
  source_withheld?: string | null;
  mime_type?: string | null;
  /** Pixel dimensions `[width, height]`. */
  dimensions_px?: [number, number] | null;
  /** 1-based page number within the source document. */
  page?: number | null;
  /** Normalized bounding box `[x0, y0, x1, y1]` in `[0, 1]`. */
  bbox_norm?: [number, number, number, number] | null;
  /** Structured table/chart payload (server enforces <= 32 KB serialized UTF-8). */
  structured_data?: unknown | null;
}

export type ExhibitNode = Omit<GraphNode, "props"> & {
  node_type: "Exhibit";
  layer: "reality";
  props: ExhibitProps;
};

/** Normalized `About` edge role vocabulary (`D-X3`, `D-X8`). */
export type AboutRole = "subject" | "object" | "topic" | "callout";

/** Properties for `ABOUT` edges (`props._type = "About"`). Legacy `{}` rows omit `role`. */
export interface AboutProps {
  role?: AboutRole | null;
}

/** Properties for `DEPICTS` multimodal depiction edges (`props._type = "Depicts"`, `D-X8`). */
export interface DepictsProps {
  role?: string | null;
}

/** Properties for server-owned `EXHIBIT_OF` custody edges (`props._type = "ExhibitOf"`, `D-X8`). */
export type ExhibitOfProps = Record<string, never>;

/** Properties for `CAUSES` causal reasoning edges (`props._type = "Causes"`, `D-X4`). */
export interface CausesProps {
  mechanism_uid?: string | null;
  necessity?: string | null;
  lag?: string | null;
  confidence_basis?: string | null;
}

export interface MeasurementPoint {
  /** Microseconds since the Unix epoch (UTC). */
  t: number;
  value: number;
  scale_applied?: number;
  period_start?: number | null;
  period_label?: string | null;
  source_uid?: string | null;
  source_ref?: string | null;
}

export interface AggregatePoint {
  /** UTC bucket start, microseconds since the Unix epoch. */
  t: number;
  value: number | null;
}

// ---- Epistemic layer prop types ----

export interface ClaimProps {
  content: string;
  claim_type?: string;
  certainty_degree?: number;
  truth_status?: string;
  scope?: string;
  quantitative_value?: number;
  unit?: string;
  uncertainty_range?: string;
  /** When the claimed event occurred (ISO 8601, may be imprecise, e.g. "2026-03"). */
  event_date?: string;
  /** Start of the interval over which the claim holds true in the world (ISO 8601). Absent = unbounded/unknown. */
  valid_from?: string;
  /** End of the interval over which the claim holds true (ISO 8601). Absent = unbounded/unknown (still valid). */
  valid_until?: string;
  /** "affirmative" | "negative" — whether the claim affirms or denies its predicate. */
  polarity?: string;
  /** Assertoric strength: "actual" | "necessary" | "likely" | "possible" | "hypothetical" | "counterfactual" | "other". */
  modality?: string;
  /** Quantifier over the subject: "universal" | "most" | "some" | "none" | "singular" | "numeric" | "other". */
  quantification?: string;
  /** Structured complement to `content`; present only for claims with one clear subject–predicate shape. */
  subject?: string;
  predicate?: string;
  object?: string;
  /** Content-addressed proposition identity (server-computed; never set by clients). */
  canonical_key?: string;
  source?: string;
}

// ---- Request types ----

export interface CaptureRequest {
  action: "source" | "snippet" | "observation";
  label: string;
  summary?: string;
  source_uid?: string;
  confidence?: number;
  salience?: number;
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface EntityRequest {
  action:
    | "create"
    | "resolve_identity"
    | "alias"
    | "resolve"
    | "fuzzy_resolve"
    | "merge"
    | "prepare_resolve"
    | "apply_resolve"
    | "resolve_candidate"
    | "undo_resolve"
    | "dismiss_candidate"
    | "undismiss_candidate"
    | "relate";
  /** Duplicate-candidate edge. Use this or source_uid, never both. */
  candidate_edge_uid?: string;
  /** Dismissal rationale, an alias of text. */
  reason?: string;
  /** Cloud journals resolve_candidate and uses the returned decision_id for undo_resolve. */
  decision_id?: string;
  attempt_epoch?: number;
  /** Standalone apply_resolve echoes the complete prepare_resolve result. */
  preparation?: Record<string, unknown>;
  /** Standalone undo_resolve requires both saved receipts. */
  pre_image?: Record<string, unknown>;
  applied?: Record<string, unknown>;
  label?: string;
  text?: string;
  canonical_uid?: string;
  alias_score?: number;
  keep_uid?: string;
  merge_uid?: string;
  limit?: number;
  source_uid?: string;
  target_uid?: string;
  edge_type?: string;
  props?: Record<string, unknown>;
  agent_id?: string;
  /** Server-canonicalized exact identity. Values may contain only strings and integers. */
  identity?: {
    namespace: string;
    key_version: 1;
    key: unknown;
  };
  /** Explicit writable Project/repository/agent Space for an identity-backed create. */
  identity_space_uid?: string;
}

export type SeriesRequest =
  | {
      action: "create";
      entity_uid: string;
      name: string;
      description?: string;
      unit?: string;
      temporality: "instant" | "period";
      period_unit?: "year" | "quarter" | "month" | "week" | "day";
      fiscal_year_end?: FiscalYearEnd;
      value_kind?: string;
      default_source_uid?: string;
      origin?: "ingest" | "connector";
      space_uid?: string;
      agent_id?: string;
    }
  | { action: "append"; series_uid: string; points: MeasurementPoint[]; agent_id?: string }
  | { action: "window"; series_uid: string; from: number; to: number; cursor?: number; limit?: number; project_uid?: string }
  | {
      action: "aggregate";
      series_uid: string;
      from: number;
      to: number;
      bucket: "year" | "quarter" | "month" | "week" | "day" | "hour";
      agg: "sum" | "mean" | "min" | "max" | "count" | "std_dev" | "last";
      fill?: "none" | "null" | "prev";
      project_uid?: string;
    }
  | { action: "latest"; series_uid: string; project_uid?: string }
  | { action: "list_for_entity"; entity_uid: string; project_uid?: string }
  | { action: "batch_latest"; entity_uids: string[]; series_names?: string[]; project_uid?: string }
  | {
      action: "batch_aggregate";
      series_uids: string[];
      from: number;
      to: number;
      bucket: "year" | "quarter" | "month" | "week" | "day" | "hour";
      agg: "sum" | "mean" | "min" | "max" | "count" | "std_dev" | "last";
      fill?: "none" | "null" | "prev";
      project_uid?: string;
    }
  | { action: "delete_series"; series_uid: string; reason?: string; agent_id?: string };

export interface CreateSeriesResponse {
  created: boolean;
  series: SeriesNode;
}

export interface AppendSeriesResponse {
  series_uid: string;
  appended: number;
  stats: Pick<SeriesProps, "n_points" | "min_t" | "max_t" | "latest_t" | "latest_value">;
}

export interface SeriesWindowResponse {
  series_uid: string;
  from: number;
  to: number;
  points: MeasurementPoint[];
  next_cursor: number | null;
}

export interface SeriesAggregateResponse {
  series_uid: string;
  from: number;
  to: number;
  bucket: string;
  agg: string;
  fill: string;
  estimated_scanned_points: number;
  points: AggregatePoint[];
}

export interface SeriesLatestResponse {
  series_uid: string;
  n_points: number;
  min_t: number | null;
  max_t: number | null;
  latest_t: number | null;
  latest_value: number | null;
  latest_period_label: string | null;
}

export interface ListSeriesResponse {
  entity_uid: string;
  series: SeriesNode[];
}

export interface BatchLatestSeriesResponse {
  entity_count: number;
  series_names: string[];
  rows: Array<{
    entity_uid: string;
    series_uid: string;
    name: string;
    unit: string | null;
    temporality: string;
    period_unit: string | null;
    n_points: number;
    latest_t: number | null;
    latest_value: number | null;
    latest_period_label: string | null;
  }>;
  coverage_complete: boolean;
}

export interface BatchAggregateSeriesResponse {
  from: number;
  to: number;
  bucket: string;
  agg: string;
  fill: string;
  estimated_scanned_points: number;
  series: Array<{
    series_uid: string;
    name: string;
    unit: string | null;
    estimated_scanned_points: number;
    points: AggregatePoint[];
  }>;
}

export interface DeleteSeriesResponse {
  series_uid: string;
  deleted: boolean;
  tombstoned_points: number;
}

export interface ArgumentRequest {
  claim: { label: string; confidence?: number; props?: Record<string, unknown> };
  evidence?: { label: string; props?: Record<string, unknown> }[];
  warrant?: { label: string; props?: Record<string, unknown> };
  argument?: { label: string; props?: Record<string, unknown> };
  refutes_uid?: string;
  extends_uid?: string;
  supersedes_uid?: string;
  contradicts_uid?: string;
  source_uids?: string[];
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface InquiryRequest {
  action: "hypothesis" | "theory" | "paradigm" | "anomaly" | "assumption" | "question" | "open_question";
  label: string;
  summary?: string;
  anomalous_to_uid?: string;
  assumes_uid?: string[];
  tests_uid?: string;
  addresses_uid?: string;
  supersedes_uid?: string;
  produces_uid?: string;
  confidence?: number;
  salience?: number;
  related_uids?: string[];
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface StructureRequest {
  action: "concept" | "pattern" | "mechanism" | "model" | "model_evaluation" | "analogy" | "inference_chain" | "reasoning_strategy" | "sensitivity_analysis" | "theorem" | "equation" | "method" | "experiment";
  label: string;
  summary?: string;
  analogous_to_uid?: string;
  transfers_to_uid?: string[];
  evaluates_uid?: string;
  outperforms_uid?: string;
  chain_steps?: string[];
  derived_from_uid?: string[];
  proven_by_uid?: string;
  method_uid?: string;
  describes_uid?: string;
  part_of_uid?: string;
  supersedes_uid?: string;
  produces_uid?: string;
  related_uids?: string[];
  confidence?: number;
  salience?: number;
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface CommitmentRequest {
  action: "goal" | "project" | "milestone";
  label: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  parent_uid?: string;
  motivated_by_uid?: string[];
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface DeliberationRequest {
  action: "open_decision" | "add_option" | "add_constraint" | "resolve" | "get_open";
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  decision_uid?: string;
  chosen_option_uid?: string;
  blocks_uid?: string;
  informs_uid?: string[];
  /** ISO 8601 date when resolve-time context was available. */
  as_of_date?: string;
  /** Session whose retrieval context informed the resolution. */
  session_id?: string;
  /** Optional identifier of the decision-time retrieval trace. */
  retrieval_trace_id?: string;
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface ProcedureRequest {
  action: "create_flow" | "add_step" | "add_affordance" | "add_control";
  label: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  flow_uid?: string;
  previous_step_uid?: string;
  uses_affordance_uids?: string[];
  goal_uid?: string;
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface RiskRequest {
  action: "assess" | "get_assessments";
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  assessed_uid?: string;
  filter_uid?: string;
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface SessionRequest {
  action: "open" | "trace" | "close" | "journal";
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  session_uid?: string;
  relevant_node_uids?: string[];
  harness?: "claude-code" | "codex" | "generic";
  harness_session_id?: string;
  model?: string;
  props?: Record<string, unknown>;
  agent_id?: string;
  /**
   * Server-side replay key (`/memory/session` supports it on every action):
   * the same key with the same payload returns the stored receipt; the same
   * key with a different payload is a 409. Use a host's operation id so a
   * re-run compaction capture or trace is byte-identical.
   */
  idempotency_key?: string;
}

/** Caller-authored content for a governed skill candidate. */
export interface SkillDistillProps {
  /** Stable agentskills.io identifier: 1-64 lowercase letters, digits, or hyphens. */
  name: string;
  /** Human-readable trigger guidance (1-1024 characters; XML tags are rejected). */
  description: string;
  /** Complete SKILL.md body, capped by the server at 64 KiB. */
  content: string;
  license?: string;
}

interface DistillRequestBase {
  label: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  summarizes_uids?: string[];
  session_uid?: string;
  work_uid?: string;
  execution_uid?: string;
  idempotency_key?: string;
  supersedes_uid?: string;
  agent_id?: string;
}

interface SummaryOrLessonDistillRequest extends DistillRequestBase {
  /** Defaults to "summary" for backward compatibility. */
  output_type?: "summary" | "lesson";
  props?: Record<string, unknown>;
}

export interface SkillDistillRequest extends DistillRequestBase {
  output_type: "skill";
  props: SkillDistillProps;
}

export type DistillRequest =
  | SummaryOrLessonDistillRequest
  | SkillDistillRequest;

interface MemoryConfigFields {
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  props?: Record<string, unknown>;
  agent_id?: string;
  /** Space to create with ensure_space, or the target of remember instructions. */
  space_uid?: string;
  /** Instruction text for `set_remember_instructions`; empty clears it. */
  text?: string;
}

export type MemoryConfigRequest = MemoryConfigFields & (
  | { action: "set_preference"; value?: string; explicit?: boolean; as_known_on?: string }
  | { action: "get_preferences" | "get_policies"; known_on?: string }
  | { action: "set_policy" | "set_remember_instructions" | "get_remember_instructions" }
  | { action: "ensure_space"; space_uid: string }
  /** Operator-only backfill lists eligible Spaces by default. */
  | { action: "backfill_space_nodes"; dry_run?: boolean }
);

// ---- Memory fast path (POST /memory/remember, POST /memory/forget) ----

export interface RememberOptions {
  /**
   * Caller-owned idempotency and upsert key. Re-sending the same `custom_id`
   * with new text edits the same node (version bump, history kept); with the
   * same text it is a no-op.
   */
  custom_id?: string;
  /** Node label; defaults to the first line of `text` (80 chars). */
  label?: string;
  props?: Record<string, unknown>;
  confidence?: number;
  salience?: number;
  agent_id?: string;
  /** Explicit target Space; default is the org space. */
  space_uid?: string;
  /**
   * Without a `custom_id`, what to do on an exact write-time-resolution hit:
   * `reuse` (default) returns the existing node, `create` inserts anyway.
   */
  on_near_duplicate?: "reuse" | "create";
  /**
   * `false` waits until the vector is stored, so the memory is searchable by
   * meaning when the call resolves. `true` returns once the text is stored;
   * the vector follows in the background. Omitted, the server decides:
   * MindGraph Cloud returns early.
   */
  async_embed?: boolean;
}

export interface RememberRequest extends RememberOptions {
  text: string;
}

export interface RememberResponse {
  uid: string;
  custom_id: string | null;
  /** `inserted` (201) | `updated` | `unchanged` | `reused` (200). */
  action: "inserted" | "updated" | "unchanged" | "reused";
  label: string;
  version: number;
  space_uid: string;
  /** True when the vector was stored before this response. */
  embedded: boolean;
  /**
   * `vector_pending`: the vector is not stored yet but is owed. With
   * `vector: false` and no `vector_pending`, the server has no embedding
   * provider. Absent on older servers.
   */
  searchable: { bm25: boolean; vector: boolean; vector_pending?: boolean };
  /** Similar memories found by meaning. Empty when the `semantic` band did not run. */
  near_duplicates: unknown[];
  /**
   * Which duplicate checks ran before the write. A write that returns before
   * its vector is stored skips `semantic`. Empty with a `custom_id`. Absent
   * on older servers.
   */
  bands_evaluated?: Array<"exact" | "alias" | "semantic">;
  /** The Space's `remember_instructions`, if set. */
  remember_instructions: string | null;
}

export type ForgetTarget = { uid: string; custom_id?: never } | { custom_id: string; uid?: never };

export interface ForgetOptions {
  /** Preview the affected edges without changing anything. */
  dry_run?: boolean;
  /** Also tombstone connected edges (default true). */
  cascade?: boolean;
  reason?: string;
  agent_id?: string;
}

export type ForgetRequest = ForgetTarget & ForgetOptions;

export interface ForgetResponse {
  uid: string;
  label: string;
  dry_run: boolean;
  cascade: boolean;
  /** Present on a dry run. */
  would_tombstone_edges?: number;
  /** Present after execution. */
  action?: "forgotten";
  edges_tombstoned?: number;
  /** Edge uids removed (or that would be); undo each with `/evolve restore_edge`. */
  edge_uids: string[];
  /**
   * Source passages the forget hides (or would hide on a dry run), and passages it keeps
   * because the memory was extracted from more than 10 of them. Servers before
   * mindgraph-rs #351 omit them.
   */
  source_passages_withheld?: number;
  source_passages_kept?: number;
  would_withhold_source_passages?: number;
  would_keep_source_passages?: number;
  /**
   * Other live memories, among those the caller can see, that still hold this memory's
   * label as an alias (at most 100); they are left as they are. Servers before
   * mindgraph-rs #371 omit it.
   */
  aliases_kept?: number;
  undo: { node: string; edges: string };
}

export interface MemorySyncRequest {
  action: "scan" | "begin" | "record" | "finalize" | "status" | "abandon";
  provider?: string;
  repo_id?: string;
  logical_path?: string;
  content_hash?: string;
  content?: string;
  source_uid?: string;
  execution_uid?: string;
  assertion_fingerprint?: string;
  planned_fingerprints?: string[];
  current_fingerprints?: string[];
  source_selector?: Record<string, unknown>;
  capture_type?: "lesson" | "journal" | "claim" | "decision" | "risk";
  label?: string;
  summary?: string;
  props?: Record<string, unknown>;
  expected_execution_version?: number;
  baseline_version?: number;
  repo_space_uid?: string;
  file_present?: boolean;
  agent_id?: string;
}

export interface PlanRequest {
  action:
    | "create_task"
    | "create_plan"
    | "add_step"
    | "update_status"
    | "get_plan"
    | "resume_work"
    | "claim_task"
    | "heartbeat"
    | "start_iteration"
    | "checkpoint_iteration"
    | "block_task"
    | "complete_task"
    | "abandon_iteration"
    | "release_lease";
  /** create_task only. */
  space_uid?: string;
  /** claim_task only. */
  wip_limit?: number;
  expected_outcome?: string;
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  goal_uid?: string;
  task_uid?: string;
  plan_uid?: string;
  step_uid?: string;
  execution_uid?: string;
  session_uid?: string;
  depends_on_uids?: string[];
  target_uid?: string;
  status?: string;
  task_status?: string;
  step_status?: string;
  execution_status?: "completed" | "failed" | "abandoned";
  expected_version?: number;
  lease_epoch?: number;
  lease_ttl_secs?: number;
  idempotency_key?: string;
  allow_takeover?: boolean;
  release_lease?: boolean;
  override_reason?: string;
  scope_uids?: string[];
  limit?: number;
  input_snapshot?: Record<string, unknown>;
  output_snapshot?: Record<string, unknown>;
  side_effects?: string[];
  outcome?: string;
  error?: string;
  next_action?: string;
  checkpoint_summary?: string;
  test_summary?: string;
  produces_node_uids?: string[];
  related_uids?: string[];
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface GovernanceRequest {
  action:
    | "create_policy"
    | "set_policy_status"
    | "set_agent_status"
    | "set_budget"
    | "request_approval"
    | "resolve_approval"
    | "get_pending"
    | "check";
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  governed_uid?: string;
  /** For standalone status changes. Cloud uses its management API for policies and managed agents. */
  policy_uid?: string;
  agent_uid?: string;
  status?: "shadow" | "published" | "rejected" | "active" | "suspended" | "archived";
  approval_uid?: string;
  approved?: boolean;
  requires_plan_uid?: string;
  act?: string;
  target?: GovernanceTarget;
  purpose?: string;
  context?: Record<string, unknown>;
  mode?: "permit_default" | "deny_default";
  tier?: "native" | "checkpoint" | "advisory" | "dry_run";
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface GovernanceTarget {
  node_uid?: string;
  document_uid?: string;
  node_type?: string;
  ontology_class?: string;
  tags?: string[];
  space?: string;
  classifications?: string[];
  tool_name?: string;
  tool_annotations?: string[];
  execution_uid?: string;
  action?: string;
  mutability?: "read" | "write";
  target_uids?: string[];
}

export interface ExecutionRequest {
  action: "start" | "complete" | "fail" | "register_agent" | "get_executions";
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  plan_uid?: string;
  executor_uid?: string;
  affordance_uid?: string;
  execution_uid?: string;
  produces_node_uid?: string;
  filter_plan_uid?: string;
  related_uids?: string[];
  input_snapshot?: Record<string, unknown>;
  output_snapshot?: Record<string, unknown>;
  side_effects?: string[];
  outcome?: string;
  error?: string;
  props?: Record<string, unknown>;
  agent_id?: string;
}

export interface RetrieveRequest {
  /**
   * Retrieval action. Note: `"semantic"` requires a configured embedding
   * provider on the server; for semantic search use `retrieveContext()` instead.
   */
  action: "text" | "semantic" | "hybrid" | "forage" | "active_goals" | "open_questions" | "weak_claims" | "pending_approvals" | "unresolved_contradictions" | "merge_candidates" | "stale_derivations" | "curation_counts" | "preferences" | "layer" | "recent";
  /**
   * Required for `"text"`, `"semantic"`, `"hybrid"`, `"forage"`. Optional for
   * `"preferences"`: with a `query` you get topic-relevant preferences (the
   * semantic leg bridges low lexical overlap — e.g. "suggest a hotel"
   * surfaces a stored "loved the rooftop pool"); without one you get all
   * preferences, most salient first. Either way the result is a
   * `SearchResult[]` (score = relevance with a query, salience without).
   * Use `"preferences"` for advice/recommendation requests so answers
   * reflect what the user likes.
   */
  query?: string;
  /** Corpus Project whose member sources define the retrieval boundary. */
  project_uid?: string;
  k?: number;
  threshold?: number;
  layer?: string;
  node_types?: string[];
  confidence_min?: number;
  salience_min?: number;
  limit?: number;
  offset?: number;
  /**
   * Hybrid action only: attach per-leg contributions (`legs`) to each
   * result — the "why retrieved" detail. Requires server ≥ 1.2.0; older
   * servers ignore the field.
   */
  explain?: boolean;
  /**
   * `recent` action only: restrict to nodes created at/after this unix
   * timestamp (seconds). Filters by INGESTION time, not event time.
   */
  created_after?: number;
  /**
   * `recent` action only: restrict to nodes created at/before this unix
   * timestamp (seconds). Filters by INGESTION time, not event time.
   */
  created_before?: number;
  /**
   * When true (`text`/`semantic`/`hybrid`), annotate each result's `node` with
   * `source_documents` (`[{uid, title, ingested_by_name?, occurred_at?}]`) —
   * provenance for citing "which teammate's notes" (D3). Requires server ≥ 1.8.0.
   */
  include_sources?: boolean;
  /** Re-admit operational ledger and work-state nodes, excluded by default. */
  include_ledger?: boolean;
  /**
   * Post-filter on how the node was created: `"document"`, `"session"` or
   * `"agent"`.
   */
  source?: "document" | "session" | "agent";
  /** `forage` only: inhibit invalidated claims/derivations (default true). */
  inhibit_invalidated?: boolean;
  /** `forage` only: inhibit superseded nodes (default true). */
  inhibit_superseded?: boolean;
  /** `forage` only: cap on bridge entity degree (1..500). */
  max_bridge_degree?: number;
  /** `forage` only: minimum anchor score floor (0..100). */
  min_anchor_score?: number;
  /** `forage` only: HNSW associative distance cap (0..2). */
  hnsw_max_dist?: number;
  /** `forage` only: recorded-time upper bound (unix seconds). */
  recorded_by?: number;
  /** `forage` only: world-time upper bound (ISO-8601). */
  occurred_before?: string;
}

export type ForageStopReason =
  | "sufficient"
  | "budget_reached"
  | "insufficient_evidence";

export interface ForageItem {
  uid: string;
  node_type: string;
  label: string;
  summary: string;
  facet: string;
  document_uid: string | null;
  score: number;
}

export interface ForageResponse {
  mode: "forage";
  query: string;
  stop_reason: ForageStopReason;
  bridge_count: number;
  inhibited_count: number;
  returned_count: number;
  items: ForageItem[];
}

export interface CurationCounts {
  contradictions: number;
  merge_candidates: number;
  stale_derivations: number;
}

export type RetrieveResponse<A extends RetrieveRequest["action"]> =
  A extends "forage" ? ForageResponse :
  A extends "curation_counts" ? CurationCounts :
  unknown[];

export interface ForageLegSummary {
  stop_reason?: ForageStopReason;
  items_returned: number;
  items_added: number;
  items_promoted: number;
  bridge_count: number;
  inhibited_count: number;
  skipped?: string;
}

export interface TraverseRequest {
  action:
    | "chain"
    | "neighborhood"
    | "path"
    | "subgraph"
    | "top_k_paths"
    | "epistemic_support"
    | "pareto_paths"
    | "atms_support"
    | "cycles"
    | "thematic_highways";
  start_uid: string;
  end_uid?: string;
  /** `atms_support` / `cycles`: additional target or seed UIDs (up to 50 total). */
  target_uids?: string[];
  max_depth?: number;
  direction?: "outgoing" | "incoming" | "both";
  edge_types?: string[];
  exclude_edge_types?: string[];
  weight_threshold?: number;
  /** Include ingestion/provenance edges excluded by default. */
  include_provenance?: boolean;
  /** Global distinct-node budget, including the seed (default 500). */
  max_nodes?: number;
  /** `top_k_paths` / `epistemic_support` / `thematic_highways`: result count cap. */
  k?: number;
  /** Max edges per path (`top_k_paths`, `epistemic_support`, `pareto_paths`, `atms_support`, `cycles`). */
  max_hops?: number;
  /** `top_k_paths` only: prune paths whose min-plus cost exceeds this. */
  max_cost?: number;
  /** `pareto_paths` only: unix epoch seconds used to score staleness tiers. */
  reference_time?: number;
  /** `thematic_highways` only: maximum cosine distance in upper HNSW layers (default 0.55). */
  max_distance?: number;
}

/** One result of the `top_k_paths` traverse action: the k-cheapest complete
 * min-plus paths (engine `min_cost_k` semiring aggregation in recursion).
 * `PathStep` instead exposes one cheapest witness per admitted node. */
export interface ScoredPath {
  node_uids: string[];
  labels: string[];
  /** Σ −ln(weight) along the path; lower = stronger evidence chain. */
  cost: number;
}

/** EA7 Use 2 survival classification composing invalidation/supersession/contradiction
 * signals with surviving multi-hop epistemic support chains. */
export type SupportSurvivalStatus =
  | "supported"
  | "unbacked"
  | "partially_invalidated"
  | "unsupported_invalidated";

/** One weighted epistemic support chain returned by `POST /traverse` (`action: "epistemic_support"`). */
export interface EpistemicSupportChain {
  node_uids: string[];
  labels: string[];
  /** Cumulative log-space cost Σ −ln(clamp(edge.confidence * premise.confidence, 1e-9, 1)). */
  support_cost: number;
  /** `exp(-support_cost)` clamped to `[0, 1]`; ranking/triage score, not a Bayesian posterior. */
  derived_confidence: number;
  hop_count: number;
}

/** Response from `POST /traverse` with `action: "epistemic_support"` (`EA7` Use 2). */
export interface EpistemicSupportResponse {
  mode: "epistemic_support";
  start_uid: string;
  k: number;
  max_hops: number;
  has_broken_dependency: boolean;
  survival_status: SupportSurvivalStatus;
  score_semantics: "ranking_triage_not_bayesian_posterior";
  chains: EpistemicSupportChain[];
}

export interface ParetoFrontierNode {
  node_uid: string;
  label: string;
  uncertainty_tier: number;
  staleness_tier: number;
  hub_dilution_tier: number;
}

export interface ParetoPathsResponse {
  mode: "pareto_paths";
  start_uid: string;
  end_uid: string | null;
  max_hops: number;
  reference_time: number;
  frontier: ParetoFrontierNode[];
}

export type AtmsSupportStatus = "supported" | "unsupported" | "truncated";

export interface AtmsWitnessEnvironment {
  assumption_uids: string[];
  labels: string[];
}

export interface AtmsTargetSupport {
  node_uid: string;
  label: string;
  status: AtmsSupportStatus;
  witness_limit_reached: boolean;
  minimal_witnesses: AtmsWitnessEnvironment[];
}

export interface AtmsSupportResponse {
  mode: "atms_support";
  start_uid: string;
  target_uids: string[];
  max_hops: number;
  targets: AtmsTargetSupport[];
}

export interface RelationCycleComponent {
  component_id: number;
  node_uids: string[];
  labels: string[];
}

export interface RelationCyclesResponse {
  mode: "cycles";
  start_uid: string;
  seed_uids: string[];
  max_hops: number;
  cycles: RelationCycleComponent[];
}

export interface ThematicHighwayNeighbor {
  node_uid: string;
  label: string;
  layer: number;
  distance: number;
}

export interface ThematicHighwaysResponse {
  mode: "thematic_highways";
  start_uid: string;
  k: number;
  max_distance: number;
  neighbors: ThematicHighwayNeighbor[];
}

interface EvolveFields {
  label?: string;
  summary?: string;
  confidence?: number;
  salience?: number;
  props_patch?: Record<string, unknown>;
  reason?: string;
  cascade?: boolean;
  half_life_secs?: number;
  min_salience?: number;
  min_age_secs?: number;
  agent_id?: string;
}

export type EvolveRequest = EvolveFields & (
  | { action: "update"; uid: string; drop_prior_wording?: boolean }
  | {
      action: "tombstone" | "restore" | "decay" | "history"
        | "tombstone_edge" | "restore_edge" | "tombstone_cascade";
      uid: string;
    }
  | { action: "snapshot"; uid: string; version: number; known_on?: never }
  | { action: "snapshot"; uid: string; known_on: string; version?: never }
  // An as_known_on bound makes these writes fail closed in a historical view.
  | ({ as_known_on?: string } & (
    | { action: "promote_space"; uid: string; destination_space_uid: string }
    | { action: "correct"; uid: string; expected_version: number; expected_superseded?: boolean }
    | { action: "retract"; uid: string; expected_version: number; mode: "unlink_document"; document_uid: string }
    | { action: "retract"; uid: string; expected_version: number; mode: "workspace"; confirm_shared?: boolean }
    | { action: "undo_correction"; correction_id: string; uid?: string }
  ))
);

// ---- Ingestion types ----

/**
 * Maps a 1-based page number to the **UTF-8 byte offset** where that page begins
 * in `content`. `char_start` is a byte offset, NOT a codepoint count — count
 * UTF-8 bytes (`new TextEncoder().encode(s).length`), not `s.length`, or pages
 * will be wrong for any non-ASCII document.
 */
export interface PageOffset {
  page: number;
  char_start: number;
}

/**
 * A named participant in a conversation/transcript. Supplied at ingest so
 * extraction can map generic speaker labels ("Interviewer:") to real people
 * and attribute claims/preferences/demands to the named person.
 */
export interface Participant {
  name: string;
  organization?: string;
  role?: string;
}

export interface IngestChunkRequest {
  content: string;
  chunk_type?: string;
  document_uid?: string;
  chunk_index?: number;
  label?: string;
  layers?: string[];
  agent_id?: string;
  /**
   * Optional ontology schema id. When set, the per-chunk ontology extraction
   * pass runs inline after cognitive extraction and submits proposed domain
   * objects/relations. Presence alone triggers it.
   */
  ontology_schema_id?: string;
}

export interface IngestChunkResponse {
  chunk_uid: string;
  nodes_created: number;
  nodes_deduplicated: number;
  edges_created: number;
  extracted_node_uids: string[];
  errors: string[];
}

export interface IngestDocumentRequest {
  content: string;
  title?: string;
  /** Corpus Project to attach the ingested document to. */
  project_uid?: string;
  /**
   * The Space the document and everything extracted from it are written to;
   * the organization's shared space when omitted. Resolution and grounding
   * stay inside it; Layer 7 options and a Project in another Space are refused.
   */
  space_uid?: string;
  document_type?: string;
  /** Semantic content type: "article" (default), "meeting_notes", "journal". Drives default extraction layers. */
  content_type?: string;
  source_uri?: string;
  chunk_size?: number;
  chunk_overlap?: number;
  layers?: string[];
  agent_id?: string;
  /** Paper metadata */
  authors?: string[];
  abstract_text?: string;
  doi?: string;
  publication_date?: string;
  journal?: string;
  keywords?: string[];
  citation_count?: number;
  arxiv_id?: string;
  language?: string;
  /** Per-page character offsets into `content`, used to map extractions back to source pages. */
  page_offsets?: PageOffset[];
  /** Total number of pages in the source document. */
  page_count?: number;
  /** MIME type of the original source (e.g. "application/pdf"). */
  mime_type?: string;
  /** Re-ingest even if a document with the same content was already ingested. */
  force_reingest?: boolean;
  /**
   * Optional ontology schema id. When set, the ontology extraction pass runs
   * after cognitive passes. Presence alone triggers it (no `"ontology"` layer
   * required), so auto-classified documents still get typed extraction.
   */
  ontology_schema_id?: string;
  /** Named conversation participants — maps speaker labels to real people. */
  participants?: Participant[];
  /** When the document/conversation occurred (ISO-8601, imprecision ok). */
  occurred_at?: string;
  /** Free-text context grounding attribution during extraction. */
  context?: string;
}

/** `GET /ingest/documents`: live Documents whose `source_uri` starts with a prefix. */
export interface ListDocumentsParams {
  source_uri_prefix: string;
  /** 1–500, default 100. */
  limit?: number;
  offset?: number;
}

export interface ListedDocument {
  uid: string;
  title: string;
  source_uri: string;
  processing_status: string;
  created_at: number;
}

export interface ListDocumentsResponse {
  documents: ListedDocument[];
  offset: number;
  limit: number;
  has_more: boolean;
}

/** One admitted source of a node, from `GET /node/{uid}/provenance`. */
export interface ProvenanceSource {
  document_uid: string;
  chunk_uid?: string;
  title: string;
  document_type: string;
  processing_status: string;
  /** The source passage the node was extracted from, when known. */
  quote?: string;
  page_start?: number;
  page_end?: number;
  link_kind: string;
}

/** `GET /node/{uid}/provenance` (fields the SDK types; the server sends more). */
export interface NodeProvenance {
  contract: string;
  origin: string;
  supporting_sources: ProvenanceSource[];
  total_admitted_sources: number;
  sources_truncated: boolean;
  is_stale: boolean;
  [key: string]: unknown;
}

export interface IngestDocumentResponse {
  job_id: string;
  document_uid: string;
  /**
   * True when the document was recognized as a duplicate and ingestion was
   * skipped, or when a session ingest repeated an `idempotency_key`. `job_id`
   * is empty in both cases.
   */
  deduplicated?: boolean;
  /** Persisted status for a reused document, or `"processing"` for a new job. */
  processing_status?: string;
  /** Present on dedup when a requested ontology schema could not be applied. */
  ontology_schema_not_applied?: string;
  /** Immutable generation manifest ID (`document-status.v1`); `null` when flag-off or legacy dedup. */
  generation_id?: string | null;
  /** Durable execution attempt ID (`document-status.v1`); `null` when flag-off or legacy dedup. */
  attempt_id?: string | null;
}

export interface ResumeDocumentRequest {
  layers?: string[];
  agent_id?: string;
  /** Spend guard (`document-status.v1`): must be `true` to redo completed passes whose pipeline digest changed. */
  reprocess?: boolean;
}

export interface ResumeDocumentResponse {
  job_id: string;
  document_uid: string;
  chunks_to_resume: number;
  total_chunks?: number;
  /** Immutable generation manifest ID (`document-status.v1`); `null` when flag-off. */
  generation_id?: string | null;
  /** Durable execution attempt ID (`document-status.v1`); `null` when flag-off. */
  attempt_id?: string | null;
}

// ---- Document Readiness Lifecycle (document-status.v1) ----

export type ReadinessDimension = "lexical" | "vector" | "extraction";

export type DimensionState = "ready" | "not_ready" | "unknown" | "not_requested";

export type AttemptState =
  | "running"
  | "completed"
  | "partial"
  | "failed"
  | "cancelled"
  | "cancelled_by_deletion"
  | "interrupted"
  | "failed_abandoned";

export interface DocumentStatusReadiness {
  lexical: DimensionState;
  vector: DimensionState;
  extraction: DimensionState;
}

export interface DocumentStatusError {
  code: string;
  message: string;
  retriable: boolean;
}

export interface DocumentStatus {
  contract: "document-status.v1";
  document_uid: string;
  document_version: number;
  generation_id: string | null;
  attempt_id: string | null;
  job_id: string | null;
  job_available: boolean;
  processing_status: string;
  attempt_state: AttemptState | null;
  content_revision: string | null;
  pipeline_digest: string | null;
  readiness: DocumentStatusReadiness;
  observed_at: string;
  error: DocumentStatusError | null;
}

export interface GetDocumentStatusOptions {
  /** Cancels the status HTTP request. */
  signal?: AbortSignal;
}

export interface WaitForDocumentOptions {
  /** Recommended: pass receipt.attempt_id. If omitted, pins first observed non-null attempt_id. */
  attemptId?: string;
  /** Target readiness dimension to wait for. Default: `"extraction"`. */
  until?: ReadinessDimension;
  /** Total wait deadline in ms. Default: `60_000`; must be a finite integer in `[1, 300_000]`. */
  timeoutMs?: number;
  /** Poll interval in ms. Default: `1_000`; clamped `>= 100` ms. */
  intervalMs?: number;
  /** Cancels client polling ONLY; never cancels the server job or resubmits content. */
  signal?: AbortSignal;
}

export interface IngestSessionRequest {
  content: string;
  title?: string;
  session_uid?: string;
  chunk_size?: number;
  chunk_overlap?: number;
  layers?: string[];
  agent_id?: string;
  /** Optional ontology schema id — triggers the ontology post-pass over the transcript's chunks. */
  ontology_schema_id?: string;
  /** Named conversation participants — maps speaker labels to real people. */
  participants?: Participant[];
  /** When the conversation occurred (ISO-8601, imprecision ok). */
  occurred_at?: string;
  /** Free-text context grounding attribution during extraction. */
  context?: string;
  /**
   * Makes a retry safe. A request whose key already produced a transcript
   * returns that Document with `deduplicated: true` and an empty `job_id`
   * instead of storing a second one. At most 255 bytes. A server that predates
   * the key ignores it. The client never retries this call on its own.
   */
  idempotency_key?: string;
}

export interface RetrieveContextRequest {
  query: string;
  /** Corpus Project whose member sources define the retrieval boundary. */
  project_uid?: string;
  /** Max graph nodes to return (default 10). */
  node_limit?: number;
  /** Max wiki articles to return (default 3). Set to 0 to skip. */
  article_limit?: number;
  /** Omit for server defaults on text reads. Zero excludes source windows. */
  chunk_limit?: number;
  node_types?: string[];
  layer?: string;
  include_graph?: boolean;
  min_similarity?: number;
  /** Reserve up to this many node slots for cheapest-first graph expansion.
   * Default 0 preserves direct-only retrieval. */
  graph_expansion_limit?: number;
  /** Maximum graph-expansion hops (default 2). */
  graph_max_depth?: number;
  /**
   * M3 as-of (valid time): ISO-8601 date to judge validity windows against.
   * Windowed nodes then carry `valid_at_time` instead of `currently_valid`.
   */
  valid_at?: string;
  /**
   * Point-in-time perspective: answer with what had been **stated** by this
   * ISO-8601 date. A node is admitted when at least one of its source
   * documents was stated (`occurred_at`, else `publication_date`) on or
   * before the date; its own fact dates never exclude it (a plan stated in
   * June about next year is admitted). Nodes stated on both sides of the
   * date keep only their earlier sources and withhold the merged summary
   * (`spans_as_of`); undated nodes stay; closed claims stay (annotated
   * `valid_at_time: false`). Also sets the validity-annotation reference
   * when `valid_at` is absent. Wiki articles are skipped under a
   * time-scoped read. The response's `time_filter.axis` is
   * `statement_time`; use `occurred_from` / `occurred_to` for a fact-time
   * window. (Server 1.14+: before, `as_of` filtered on fact time.)
   */
  as_of?: string;
  /**
   * Inclusive occurrence window (ISO-8601, imprecision ok): only nodes and
   * chunks whose effective interval overlaps it are returned. Undated nodes
   * are excluded under a window. Either bound may be omitted.
   */
  /**
   * Evidence plan R2 (server 1.14+): `"text"` adds `context_text`,
   * `used_tokens`, `truncated` and `omitted` — the canonical rendering every
   * door shares (dated items, supersession and conflict markers, a hard
   * budget). Default `"json"`.
   */
  format?: "json" | "text";
  /** Token budget for `format: "text"` (minimum 256; default 8000). */
  max_tokens?: number;
  /** Order of `graph.nodes` in the JSON: `"rank"` (default) or `"chronological"`. */
  sort?: "rank" | "chronological";
  /**
   * `"exhaustive"` widens retrieval for list/count questions; omitted lets
   * the server's enumeration cue decide.
   */
  retrieval_mode?: "normal" | "exhaustive";
  occurred_from?: string;
  occurred_to?: string;
  /**
   * Recorded-time perspective: answer from what had been recorded by this
   * moment, of what is still kept. A UTC date (`"2026-05-01"`, read as the end
   * of that day) or date-time (`"2026-05-01T09:30:00Z"`). Items, links and
   * sources recorded later are left out, so a correction recorded later does
   * not mark the earlier claim as superseded. Kept items carry their current
   * content, with `changed_since: true` when they changed after the bound.
   * Deletion and access are today's at every date. Composes with `as_of` and
   * `valid_at`, which read world time.
   *
   * Needs a server with the read enabled: one with it disabled answers 400
   * `known_on_disabled`. A server that predates the field ignores it, so
   * `retrieveContext` throws `known_on_ignored` when the response carries no
   * `known_on` echo, instead of returning today's answer under a past date.
   */
  known_on?: string;
  /**
   * Re-admit operational ledger and work-state nodes (sessions, executions,
   * tasks, plans). Excluded from knowledge retrieval by default.
   */
  include_ledger?: boolean;
  /**
   * Override the server's additive cross-tree foraging leg (`POST /retrieve/context`).
   * Pass `false` to opt out or `true` to request execution
   * and emit the `forage` telemetry block.
   */
  include_forage?: boolean;
  /**
   * Bound each article's `content` to this many characters by query-aware
   * excerpting (default 6000; 0 = unlimited). The response flags `excerpted`.
   */
  article_char_limit?: number;
  /** Cosine floor for admitted articles (default 0 = off). */
  article_min_similarity?: number;
  /**
   * Attach per-leg hybrid contributions (`retrieval_legs`) to direct nodes.
   * Honored only for unscoped callers.
   */
  explain?: boolean;
  /**
   * Ontology leg control: `mode` `"auto"` (default) or `"off"`, optionally
   * restricted to one active schema. The leg runs only when the server has it
   * enabled and the org has an active schema.
   */
  ontology?: { mode?: "auto" | "off"; schema_id?: string };
  /**
   * What the caller is doing right now (an agent's task, the last turns of a
   * conversation), at most 2,000 characters. Read only by the question-aware
   * reranker; never used as a search term and never stored.
   */
  intent?: string;
  /**
   * Apply the question-aware rerank to graph-expansion candidates. Omitted
   * uses the server default (off).
   */
  rerank?: boolean;
}

export interface ArticleResult {
  uid: string;
  version?: number;
  label: string;
  content: string;
  article_type: string;
  covers_uid: string | null;
  questions: string[] | null;
  score: number;
}

export interface ListArticlesResponse {
  articles: GraphNode[];
  total: number;
  has_more: boolean;
}

/**
 * Citation provenance for a graph node: the source chunk span(s) the node was
 * extracted from. Annotated onto retrieve-context graph nodes via `source_chunks`.
 */
export interface SourceChunk {
  chunk_uid: string;
  document_uid?: string | null;
  /** UTF-8 byte offset into the chunk where the source span starts. */
  char_start: number | null;
  /** UTF-8 byte offset into the chunk where the source span ends. */
  char_end: number | null;
  /** 1-based page number where the span starts (null if no page map). */
  page_start: number | null;
  /** 1-based page number where the span ends (null if no page map). */
  page_end: number | null;
  /** The verbatim source span (when matched), else null. */
  quote: string | null;
  /**
   * Web-Annotation-style selector object pinning the node to its source span,
   * or null when no confident match. `start`/`end` are chunk-relative UTF-8 byte
   * offsets; `exact` is the durable quote; `prefix`/`suffix` give re-anchoring context.
   */
  anchor: TextSelector | null;
}

/** A Web-Annotation quote+position selector (see `SourceChunk.anchor`). */
export interface TextSelector {
  exact: string;
  prefix: string;
  suffix: string;
  start: number;
  end: number;
}

/**
 * Per-agent stance on a Claim: which agent asserts it and with what certainty.
 * Annotated onto retrieve-context graph nodes (Claim nodes) via `believed_by`.
 */
export interface BelievedBy {
  agent_uid: string;
  agent_label: string;
  /** The asserting agent's certainty in the claim, or null if unspecified. */
  confidence: number | null;
}

export interface SeriesContextAnnotation {
  uid: string;
  name: string;
  unit: string | null;
  temporality: string;
  origin: "ingest" | "connector" | string;
  binding_name?: string | null;
  /** Equivalent parallel Series; connector-backed entries sort first. */
  same_metric_as?: Array<{
    uid: string;
    name: string;
    origin: "ingest" | "connector" | string;
    binding_name?: string | null;
  }>;
  /** Omitted for an empty Series (unknown is not zero). */
  n_points?: number;
  first_t?: number | null;
  last_t?: number | null;
  latest?: {
    value: number | null;
    t: number | null;
    period_label: string | null;
  };
}

export interface RetrieveContextResponse {
  /**
   * Present only when the request set `as_of`, `occurred_from` or
   * `occurred_to`: the echoed filter plus what it excluded. World time only.
   */
  time_filter?: {
    as_of?: string;
    occurred_from?: string;
    occurred_to?: string;
    nodes_excluded: number;
    chunks_excluded: number;
    articles_excluded: boolean;
    /** `statement_time` under `as_of` (server 1.14+), `world_time` under a window. */
    axis: "world_time" | "statement_time";
    /** Nodes short of `node_limit` after admission (server 1.14+). */
    backfill_shortfall?: number;
  };
  /**
   * Present only when the request set `known_on` and the server honoured it:
   * the echoed bound and what the read did under it.
   */
  known_on?: {
    /** The request's value, echoed. */
    date: string;
    /** Returned items that changed after the bound. Omitted on the memory facade. */
    changed_since?: number;
    /** Graph expansion under the bound: skipped, or walked within it. */
    expansion?: "skipped" | "bounded";
    /** Wiki articles are compiled across time and are left out. */
    articles?: "skipped";
    /** The bound dropped candidates and fewer items than requested came back. */
    pool_short?: boolean;
  };
  /** The "now" anchor: `as_of` when given, else the request date (server 1.14+). */
  now?: string;
  /** Unresolved contradiction pairs among the returned nodes (server 1.14+). */
  conflicts?: Array<Record<string, unknown>>;
  retrieval_mode?: "exhaustive";
  retrieval_mode_source?: "request" | "cue";
  /** Present with `format: "text"`. */
  context_text?: string;
  used_tokens?: number;
  truncated?: boolean;
  omitted?: { nodes: number; chunks: number; articles: number; conflicts: number; injections?: number };
  articles?: ArticleResult[];
  chunks?: {
    chunk_uid: string;
    content: string;
    score: number;
    document_uid: string | null;
    document_title: string | null;
    chunk_index: number | null;
  }[];
  graph: {
    nodes: (Record<string, unknown> & {
      /** Version of the wording returned, including historical revisions. */
      version?: number;
      version_as_of?: number;
      source_documents?: {
        uid: string;
        title: string;
        /** User id of the teammate who ingested the source document (A4). */
        ingested_by?: string;
        /** Display name (else email) of the ingesting teammate. */
        ingested_by_name?: string;
        /** When the source conversation or document occurred (ISO-8601). */
        occurred_at?: string;
        /** Publication date of the source document (ISO-8601). */
        publication_date?: string;
      }[];
      source_chunks?: SourceChunk[];
      believed_by?: BelievedBy[];
      series?: SeriesContextAnnotation[];
      /** This node has been replaced by a newer value (Supersedes edge). */
      superseded?: boolean;
      /** UID of the node that superseded this one. */
      superseded_by?: string;
      /**
       * Whether the node's valid-time window (`props.valid_from`/`valid_until`)
       * contains today. Absent when the node carries no window — unknown is
       * not false.
       */
      currently_valid?: boolean;
      /** As-of variant of `currently_valid` when the request set `valid_at`. */
      valid_at_time?: boolean;
      /** Present when the node was added by budgeted graph expansion. */
      retrieval_origin?: "graph_expansion";
      retrieval_path_cost?: number;
      retrieval_depth?: number;
      retrieval_parent_uid?: string | null;
    })[];
    edges: Record<string, unknown>[];
  };
  /**
   * Present when the read was a session working set (`effort: "minimal"`, or
   * the `context` move of `POST /navigate`): the change list against the last
   * result and the token to send on the session's next call.
   */
  working_set?: WorkingSetBlock;
  /** Telemetry from the additive cross-tree foraging leg (present when `explain: true` or `include_forage: true`). */
  forage?: ForageLegSummary;
}

/** One line of a working set's change list. */
export interface WorkingSetChangeItem {
  uid: string;
  label?: string;
  /** For `left`: why the item left the set. */
  reason?: "faded" | "dropped" | (string & {});
  /** For `changed`: the item's standing now. */
  standing?: string;
}

/** The `working_set` block of a context read (recursive navigation D18 to D22). */
export interface WorkingSetBlock {
  /** Send this back on the session's next call. */
  token: string;
  turn: number;
  /** Whether this call re-read the current turn (a call without text). */
  reread: boolean;
  /** Items new to the set. */
  entered: WorkingSetChangeItem[];
  /** Items that were in the last result and still are. */
  kept: WorkingSetChangeItem[];
  /** Items that were in the last result and are not in this one. */
  left: WorkingSetChangeItem[];
  /** Kept items whose standing differs from the last result. */
  changed: WorkingSetChangeItem[];
  /** Pins this read does not show (not readable, not visible, or did not fit). */
  pins_not_shown?: string[];
  strength: {
    strongest_direct?: number;
    strongest_session?: number;
    /** The memory holds little on this subject. */
    nothing_strong: boolean;
  };
  /** What the walk did. Absent when the session had nothing to rank by. */
  walk?: {
    seeds_admitted: number;
    relays_per_round: number[];
    max_fanout: number;
    nodes_active: number;
    unrelayed_mass: number;
    promoted: number;
    chosen_added: number;
  };
  parameters: {
    rounds: number;
    cue_decay: number;
    cue_horizon_turns: number;
    pool_min: number;
    cues: number;
    pins: number;
    drops: number;
  };
}

// ---- Navigation (POST /navigate) ----

/**
 * A move of `POST /navigate`. A server older than the move answers 501 with
 * code `move_not_built`.
 */
export type NavigateMove =
  | "search"
  | "open"
  | "around"
  | "follow"
  | "walk"
  | "lookup"
  | "context"
  | "more"
  | "check";

/** Arguments every listing move accepts. */
export interface NavigateCommon {
  /** Token budget of the result (default 4,000; at most 8,000). */
  budget_tokens?: number;
  /** Items to show (default 20; at most 50). */
  limit?: number;
  /** Restrict the move to a corpus Project's sources. */
  project_uid?: string;
}

/**
 * A listing move: `search`, `open`, `around`, `follow`, `walk`, `lookup`,
 * `more` or `check`. Handles are `<letter>:<uid>` (`n:` item, `c:` source
 * text, `e:` entity, `d:` document); a bare full uid is also accepted.
 */
export interface NavigateMoveRequest extends NavigateCommon {
  action: Exclude<NavigateMove, "context">;
  /** `search`: what to search for. */
  query?: string;
  /** `search`: `items`, `text` (source passages) or `both` (default). */
  source?: "items" | "text" | "both";
  /** `search`: limit the item leg to these node types. */
  node_types?: string[];
  /** `open`, `around`, `follow`, `walk`, `check`: the handles to start from (at most 32). */
  handles?: string[];
  /** `follow`, `walk`: limit to these link types. */
  relations?: string[];
  /** `follow`: `out`, `in` or `both` (default). */
  direction?: "out" | "in" | "both";
  /** `follow`: hops, 1 (default) to 3. */
  depth?: number;
  /** `around`: chunks on each side, 1 (default) to 3. */
  window?: number;
  /** `walk`: rounds, 1 to 4 (default 3). */
  rounds?: number;
  /** `open`: a character range `[start, end)` of each item's text. */
  range?: [number, number];
  /** `lookup`: the identifier or name. */
  name?: string;
  /** `more`: the continuation from the previous result's `token` (or its `next`). */
  token?: string;
}

/**
 * The `context` move: the session's working set. The response is the
 * `/retrieve/context` response with a `working_set` block; send its
 * `working_set.token` on the session's next call.
 */
export interface NavigateContextRequest {
  action: "context";
  /** What the user or agent just said. Omit to re-read the current turn. */
  text?: string;
  /** Items the agent judges relevant (handles). */
  focus?: string[];
  /** Items to keep in the working set until dropped. */
  pin?: string[];
  /** Items to remove from the working set for the rest of the session. */
  drop?: string[];
  /** The working-set token from the previous call; omit to start a session. */
  token?: string;
  /** Rounds of the walk, 1 to 4. */
  rounds?: number;
  /** Limit the walk to these link types. */
  relations?: string[];
  /** The world-time point of the read (ISO-8601). */
  valid_at?: string;
  /** Token budget of the result (default 2,000; at most 8,000). */
  budget_tokens?: number;
  project_uid?: string;
}

export type NavigateRequest = NavigateMoveRequest | NavigateContextRequest;

/** Whether an item still stands. */
export type NavigateStanding =
  | { state: "current" }
  | { state: "superseded"; by: string }
  | { state: "withdrawn"; by: string; reason?: string | null }
  | { state: "invalidated"; verdict: string; hop_depth: number; root_premise?: string };

/** One item of a listing move. */
export interface NavigateItem {
  /** `<letter>:<uid>`; pass it to the next move. */
  handle: string;
  uid: string;
  version?: number;
  type: string;
  title: string;
  text: string;
  /** How the item was reached, as a sentence with handles in brackets. */
  reached: string;
  standing: NavigateStanding;
  /** Statement dates from visible source documents, ascending. */
  stated_at?: string[];
  first_stated_at?: string;
  last_stated_at?: string;
  /** True when this is the most recent statement among visible restatements on the same subject. */
  latest_on_subject?: boolean;
  /** Later visible statements on the same subject-predicate, when present. */
  later_statements?: Array<Record<string, unknown>>;
  score?: number;
  /** `open` with a range, or a cut text: the character range shown. */
  range?: [number, number];
  /** With `range`: the length of the item's whole text. */
  text_chars?: number;
  /**
   * How many items `follow` would list one step out from this one. Absent for
   * entities and when the caller's scope needs a per-item check (a Project, a
   * classification ceiling).
   */
  linked?: number;
}

/** A move valid from a result, ready to send as a request. */
export type NavigateNext = Partial<NavigateMoveRequest> & { action: NavigateMove };

/** The result of a listing move (one shape for every move, spec D10). */
export interface NavigateResult {
  move: string;
  from?: string[];
  state: "found" | "nothing_found" | "nothing_indexed" | "bad_handle" | "chain_end" | (string & {});
  shown: number;
  more_available?: number;
  /** Why the move stopped: `token budget (n)`, `item limit (n)`, `search depth`, … */
  stopped?: string | null;
  items: NavigateItem[];
  bad_handles?: string[];
  bad_handle_message?: string | null;
  notes?: string[];
  next: NavigateNext[];
  /** Continuation for `more`; absent when nothing more can be read. */
  token?: string | null;
  budget_tokens?: number;
  used_tokens?: number;
  /** The rendered result, written for a model to read. */
  text: string;
}

/** The `check` move: whether conclusions still stand. */
export type NavigateCheckRequest = NavigateMoveRequest & { action: "check" };

/**
 * The support verdict of a `check`: `undetermined` when a chain is longer
 * than the server's horizon (`max_hops`), so it could neither stand nor fall.
 */
export type NavigateSupportVerdict =
  | "stands"
  | "weakened"
  | "withdrawn"
  | "no_support_recorded"
  | "undetermined"
  | (string & {});

/** An assessed leaf at the version used by the server's single cone read. */
export interface NavigateWitness {
  uid: string;
  title: string;
  version: number;
}

/** One complete group is sufficient. Keep all members of each group together.
 * Missing assessments and possible ATMS environments do not confirm support. */
export type NavigateAssessment =
  | { status: "supported"; reason: "complete_visible_witness"; target_version: number;
      witnesses: NavigateWitness[][]; display_limited: boolean }
  | { status: "inconclusive"; reason: string; witnesses: [] };

/** One checked item: its support and where its replacement chain ends. */
export interface NavigateCheckItem {
  /** Optional diagnostics. Unlike /traverse these are arrays of UIDs. */
  atms?: {
    status: AtmsSupportStatus;
    minimal_witnesses: string[][];
    witness_limit_reached: boolean;
  };
  cycle?: { edge_types: string[]; node_uids: string[] };
  assessment?: NavigateAssessment;
  handle: string;
  uid: string;
  title: string;
  support: {
    verdict: NavigateSupportVerdict;
    /** The verdict as a sentence. */
    text: string;
    /** Surviving support chains, each a list of handles from the item to a premise. */
    chains: string[][];
    /** A chain reached the horizon with support beyond it; the verdict is then `undetermined`. */
    hop_limit_reached: boolean;
    /** More chains exist than are listed; the verdict still holds. */
    more_chains: boolean;
    max_hops: number;
  };
  head: {
    state: "current" | "superseded" | "cycle" | "undetermined" | (string & {});
    /** The standing as a sentence. */
    text: string;
    /** With `superseded`: the handles of the current replacements. */
    heads: string[];
    unreviewed_fan_in?: boolean;
  };
}

/** The result of `check`: the listing envelope with checked items. */
export interface NavigateCheckResult extends Omit<NavigateResult, "items"> {
  move: "check";
  items: NavigateCheckItem[];
}

/** Safe terminal reason. This does not authorize replaying a whole job. */
export interface JobErrorDetails {
  code: string;
  message: string;
  status: number;
  retriable: boolean;
}

export interface Job {
  id: string;
  title: string;
  status: "pending" | "processing" | "completed" | "completed_with_errors" | "failed" | "cancelled";
  progress: {
    total_chunks: number;
    processed_chunks: number;
    nodes_created: number;
    edges_created: number;
  };
  result: Record<string, unknown> | null;
  error: string | null;
  /** Absent for older servers or ordinary failures. */
  error_details?: JobErrorDetails | null;
  created_at: number;
  queue_position?: number;
}

export interface ClearResponse {
  cleared: boolean;
  nodes_removed: number;
  edges_removed: number;
  versions_removed: number;
  aliases_removed: number;
  embeddings_removed: number;
  embeddings_reconfigured?: boolean;
}

export interface GraphClearOptions {
  acknowledge_irreversible: true;
  expected_org_id: string;
}

/** Latest owner-confirmed Cloud clear. A failed job may still have removed data. */
export interface GraphClearJob {
  id: string;
  org_id: string;
  status: "running" | "completed" | "failed" | "interrupted";
  started_at: string;
  finished_at: string | null;
  result: {
    cleared: boolean;
    nodes_removed: number;
    edges_removed: number;
    embeddings_reconfigured: boolean | null;
  } | null;
  error: string | null;
}

export interface BatchRequest {
  nodes?: {
    label: string;
    /** The type, unless `props._type` names it. */
    node_type?: string;
    summary?: string;
    /** 0 to 1. */
    confidence?: number;
    /** 0 to 1. */
    salience?: number;
    props?: Record<string, unknown>;
  }[];
  edges?: {
    from_uid: string;
    to_uid: string;
    edge_type: string;
    /** 0 to 1; 0.5 when omitted. */
    weight?: number;
    /** 0 to 1; 1 when omitted. */
    confidence?: number;
    /** Fields of the link type, such as `strength` on `SUPPORTS`. */
    props?: Record<string, unknown>;
  }[];
  agent_id?: string;
}

export interface DecayRequest {
  half_life_secs: number;
  min_salience?: number;
  min_age_secs?: number;
}

export interface PurgeRequest {
  before?: number;
}

// ---- Synthesis (Projects) ----

export interface SignalsQuery {
  /**
   * Comma-separated subset of signal names to compute, e.g.
   * `"documents,entity_bridges,claim_hubs"`. If omitted, all signals run.
   */
  signals?: string;
  /**
   * Comma-separated node types used as filters for `entity_bridges` and
   * `claim_hubs`. Defaults to the server's built-in target set
   * (Person, Organization, Nation, Event, Place, Theory, Hypothesis,
   * Pattern, Mechanism, Model, Analogy).
   */
  target_types?: string;
}

export interface DocumentRef {
  uid: string;
  label: string;
}

export interface EntityBridge {
  uid: string;
  label: string;
  node_type: string;
  doc_count: number;
}

export interface ClaimHub {
  target_uid: string;
  target_label: string;
  target_type: string;
  claim_count: number;
}

export interface RankedClaimHub {
  target_uid: string;
  target_label: string;
  target_type: string;
  claim_count: number;
  distinct_doc_count: number;
  project_doc_count: number;
  dialectical_count: number;
  score: number;
  breadth_score: number;
  tension_score: number;
  density_score: number;
}

export interface ClusterClaimSample {
  uid: string;
  label: string;
  source_doc_label: string;
}

export interface EpistemicCounts {
  evidence: number;
  arguments: number;
  warrants: number;
  theories_hypotheses: number;
  contradicts_edges: number;
}

export interface ClusteredClaimHub {
  cluster_id: number;
  size: number;
  distinct_doc_count: number;
  project_doc_count: number;
  cohesion_score: number;
  epistemic_density: number;
  score: number;
  breadth_score: number;
  size_score: number;
  dominant_entity_uid: string | null;
  dominant_entity_label: string | null;
  dominant_entity_type: string | null;
  sample_claims: ClusterClaimSample[];
  epistemic_counts: EpistemicCounts;
}

export interface TheorySupportGap {
  uid: string;
  label: string;
  node_type: string;
  support_count: number;
}

export interface ConceptCluster {
  uid: string;
  label: string;
  doc_count: number;
}

export interface AnalogyCandidate {
  uid: string;
  label: string;
  summary: string;
}

export interface DialecticalPair {
  edge_type: string;
  from_uid: string;
  from_label: string;
  to_uid: string;
  to_label: string;
}

export interface SignalsResponse {
  project_uid: string;
  documents: DocumentRef[];
  entity_bridges: EntityBridge[];
  claim_hubs: ClaimHub[];
  ranked_claim_hubs: RankedClaimHub[];
  clustered_claim_hubs: ClusteredClaimHub[];
  theory_support_gaps: TheorySupportGap[];
  concept_clusters: ConceptCluster[];
  analogy_candidates: AnalogyCandidate[];
  dialectical_pairs: DialecticalPair[];
}

export interface SynthesisJobResponse {
  job_id: string;
}

// ---- Config ----

export interface MindGraphConfig {
  baseUrl: string;
  apiKey?: string;
  jwt?: string;
  orgId?: string;
  /**
   * Non-security telemetry hint for first-party adapters. The cloud accepts
   * only `dashboard`/`mcp`, normalizes everything else to `api`, and never
   * uses this value for authorization or result membership.
   */
  telemetrySurface?: "dashboard" | "mcp";
  /** Max 503 retries for reviewed reads or keyed work operations. retriable:false stops retries. Default: 3. Set to 0 to disable. */
  maxRetries?: number;
  /** Initial backoff in ms before first retry. Doubles each attempt, capped at 10 seconds. Default: 1000. */
  retryBackoffMs?: number;
  /**
   * Per-request deadline in ms. When set, each HTTP attempt is aborted after
   * this long and the call rejects with a `MindGraphError` whose `code` is
   * `"timeout"` (`status` 0, `retriable: false`). Unset (default) keeps the
   * historical behaviour: no deadline and no AbortSignal on the request.
   * Fail-open wrappers (agent memory providers) set this to a few seconds.
   */
  timeoutMs?: number;
  /**
   * HTTP transport used for every request. Defaults to the global `fetch`.
   * Hosts that must route requests through their own function, such as an
   * Obsidian plugin calling `requestUrl` to avoid CORS, pass an adapter that
   * returns a standard `Response`. The adapter receives the same `init` the
   * global `fetch` would (method, headers, body, `signal`, `redirect`) and
   * should honour `signal` so `timeoutMs` can abort it.
   */
  fetch?: (input: string, init: RequestInit) => Promise<Response>;
}

// ============================================================================
// Operational Ontology Layer (Layer 7)
// ============================================================================

/** Schema-level behavior for compiled semantic-match diagnostics. */
export type SemanticValidationMode = "off" | "advisory" | "review" | "strict";
/** Validation modes accepted by the M5.1 schema update endpoint. */
export type SemanticValidationAuthoringMode = "off" | "advisory";

/** The six storage/runtime behaviors supported by semantic profile v1. */
export type SemanticRuntimeTemplate =
  | "entity"
  | "dependent_entity"
  | "collective"
  | "relationship_object"
  | "event"
  | "observation";

/** Optional orthogonal classifications that do not introduce storage layouts. */
export type SemanticModifier = "role" | "phase" | "social_construct";

export type OntologicalBaseKind =
  | "kind"
  | "subkind"
  | "dependent_particular"
  | "collective"
  | "relator"
  | "event"
  | "quality"
  | "unspecified";

export type SemanticRigidity = "rigid" | "anti_rigid" | "unspecified";
export type SemanticIdentityMode = "provided" | "inherited" | "derived" | "unspecified";
export type SemanticDependence = "independent" | "bearer" | "external" | "unspecified";
export type SemanticTemporalMode =
  | "persistent"
  | "interval"
  | "occurrence"
  | "observation_time"
  | "unspecified";
export type SemanticMatchStatus = "candidate" | "accepted" | "rejected" | "superseded";
export type SemanticEvidenceSourceKind =
  | "corpus_span"
  | "declared_structure"
  | "sql_metadata"
  | "graph_usage"
  | "human_review"
  | "llm_classification";
export type SemanticSignalKind =
  | "own_identity"
  | "borrowed_identity"
  | "host_attachment"
  | "participant_count"
  | "membership_relation"
  | "occurs_at"
  | "observed_at"
  | "externally_assigned"
  | "lifecycle_stage"
  | "institutionally_defined"
  | "relation_endpoints";

export type ParticipantSlotKind =
  | "bearer"
  | "player"
  | "context"
  | "subject"
  | "source"
  | "participant"
  | "member"
  | "observed_entity"
  | "base_type";

/** A typed participant requirement resolved against the containing schema version. */
export interface SemanticParticipantSlot {
  name: string;
  template_slot: ParticipantSlotKind;
  object_types?: string[];
  min?: number;
  max?: number;
  relation_type?: string;
}

export type FieldSemanticKind =
  | "phase_indicator"
  | "role_indicator"
  | "internal_disposition"
  | "event_time"
  | "observed_at"
  | "source_wording";

/** Typed meaning for a concrete object field; prose is never compiled. */
export interface FieldSemantic {
  field: string;
  semantic: FieldSemanticKind;
  temporal_mode?: SemanticTemporalMode;
  lossy?: boolean;
}

export type NormativeKind = "need" | "constraint" | "obligation" | "preference" | "unspecified";

export type CanonicalAttachmentAuthority = "relation" | "reference_field";
export type CanonicalAttachmentDirection = "outgoing" | "incoming";

/** Declares which of a relation/reference-field pair owns an attachment fact. */
export interface CanonicalAttachmentBinding {
  slot: string;
  relation_type: string;
  reference_field?: string;
  authority: CanonicalAttachmentAuthority;
  direction: CanonicalAttachmentDirection;
}

/** Pins a match to one immutable global archetype template version. */
export interface SemanticTemplateRef {
  id: string;
  version: number;
}

export interface SemanticEvidenceRef {
  id: string;
  source_kind: SemanticEvidenceSourceKind;
  source_ref: string;
  asserted_by?: string;
  asserted_at?: string;
}

export interface SemanticGeneratorRef {
  id: string;
  version: number;
  proposal_ref?: string;
}

export interface SemanticSignal {
  signal: SemanticSignalKind;
  value: boolean | number | string;
  evidence_ref: SemanticEvidenceRef;
  generator?: SemanticGeneratorRef;
  confidence: number;
  observed_at?: string;
}

export interface SemanticNegativeControl {
  template: SemanticTemplateRef;
  reason: string;
}

export interface SemanticMatchAlternative {
  template: SemanticTemplateRef;
  confidence: number;
  reason: string;
  evidence?: SemanticSignal[];
}

export interface SemanticModifierMatch {
  template: SemanticTemplateRef;
  evidence: SemanticSignal[];
  negative_control: SemanticNegativeControl;
}

export interface SemanticReviewDecision {
  actor: string;
  decided_at: string;
  rationale: string;
  premises?: string[];
  supersedes?: string;
}

export interface SemanticTenantBindings {
  ontological_base_kind?: OntologicalBaseKind;
  rigidity?: SemanticRigidity;
  identity_mode?: SemanticIdentityMode;
  dependence?: SemanticDependence;
  temporal_mode?: SemanticTemporalMode;
  slots?: SemanticParticipantSlot[];
  fields?: FieldSemantic[];
  normative_kind?: NormativeKind;
  attachments?: CanonicalAttachmentBinding[];
}

export type SemanticRelationKind =
  | "association"
  | "mediation"
  | "participation"
  | "membership"
  | "characterization"
  | "part_whole"
  | "derivation"
  | "classification"
  | "unspecified";

/** Unified evidence-backed classification for object and relation types. */
export interface SemanticMatch {
  version: number;
  template: SemanticTemplateRef;
  modifiers?: SemanticModifierMatch[];
  status: SemanticMatchStatus;
  evidence: SemanticSignal[];
  negative_control: SemanticNegativeControl;
  alternatives?: SemanticMatchAlternative[];
  bindings?: SemanticTenantBindings;
  confidence: number;
  rationale: string;
  proposed_by?: SemanticGeneratorRef[];
  decision?: SemanticReviewDecision;
}

/** Field schema entry inside `OntologyObjectType.fields_json`. */
export interface FieldDefinition {
  name: string;
  /** One of: string|number|integer|boolean|date|datetime|enum|reference|array|object|json */
  type: string;
  required?: boolean;
  description?: string;
  default?: unknown;
  enum?: string[];
  reference_object_type?: string;
  array_item_type?: string;
  extraction_hint?: string;
}

/**
 * Datasource binding for an object type — the "semantic contract" mapping it to
 * an external system (SQL today). Null/absent = extracted or authored.
 * See docs/plans/layer7-semantic-contract.md §2.
 */
export interface ObjectBacking {
  kind: "sql";
  /** MDO-ready list; exactly one source is supported today. */
  sources: SqlBackingSource[];
  /** Identity key, resolved via an indexed source_pk at sync time. */
  primary_key: string;
  title_field?: string;
  sync?: BackingSync;
}

export interface SqlBackingSource {
  /** FK into external_connections — credentials live in secrets, never here. */
  connection_ref: string;
  table: string;
  /** Join/identity key within this source. */
  key: string;
  filter?: BackingFilter;
  /** object field name -> binding. Each field is owned by exactly one source. */
  field_map: Record<string, FieldBinding>;
}

export interface FieldBinding {
  column: string;
  /** indexed = projected/embedded/searchable; live = fetched on demand, never stored. */
  mode?: "indexed" | "live";
}

/** Structured predicate (column op value) — never raw SQL. */
export interface BackingFilter {
  column: string;
  op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "like" | "is_null" | "not_null";
  value?: unknown;
}

export interface BackingSync {
  mode?: "incremental" | "full";
  cursor_column?: string;
  deleted_at_column?: string;
  /** null = manual "Sync now"; cron later. */
  schedule?: string | null;
}

export interface SeriesBacking {
  connection_ref: string;
  table: string;
  entity_key_column: string;
  time_column: string;
  value_column: string;
  filter?: BackingFilter;
  cursor_column?: string;
}

export interface OntologySeriesBinding {
  id: string;
  schema_id: string;
  org_id: string;
  name: string;
  entity_type: string;
  unit?: string | null;
  temporality: "instant" | "period";
  period_unit?: "year" | "half" | "quarter" | "month" | "week" | "day" | null;
  fiscal_year_end: { month: number; day: number };
  backing: SeriesBacking;
  cursor_value?: string | null;
  last_domain_time?: string | null;
  reconcile_periods: number;
  last_source_keys: string[];
  last_reconciliation?: {
    deleted_source_keys: string[];
    deleted_count: number;
    policy: "rows_retained";
    completed_at: string;
  } | null;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

/** Datasource binding for a relation type (FK column or M:M join table). */
export type RelationBacking =
  | {
      kind: "sql_fk";
      connection_ref: string;
      fk_table: string;
      fk_column: string;
      /** `table.column` the FK references (the other side's PK). */
      references: string;
    }
  | {
      kind: "sql_join_table";
      connection_ref: string;
      table: string;
      from_column: string;
      to_column: string;
    };

export interface OntologySchema {
  id: string;
  org_id: string;
  name: string;
  description?: string;
  status: "draft" | "active" | "deprecated" | "archived";
  version: number;
  /**
   * Advisory semantic-profile validation is opt-in per schema. Optional so the
   * SDK tolerates servers that predate the field (the server itself defaults
   * absent rows to "off").
   */
  semantic_validation_mode?: SemanticValidationMode;
  propose_status?: "pending" | "running" | "ready" | "failed" | null;
  propose_job_id?: string | null;
  propose_error?: string | null;
  /** Durable terminal reason; absent on older servers. Review partial drafts before retry. */
  propose_error_details?: OntologyProposeErrorDetails | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
  activated_at?: string | null;
  archived_at?: string | null;
}

export interface OntologyObjectType {
  id: string;
  schema_id: string;
  org_id: string;
  name: string;
  display_name?: string | null;
  description?: string | null;
  fields_json: FieldDefinition[];
  required_fields: string[];
  identity_fields: string[];
  aliases: string[];
  examples_json: Record<string, unknown>[];
  extraction_hints?: string | null;
  default_confidence: number;
  review_policy: "always" | "low_confidence" | "never";
  /** Accepted semantic match. Candidates remain in the proposal ledger. */
  semantic_match?: SemanticMatch | null;
  /** Datasource binding (null = extracted/authored). */
  backing?: ObjectBacking | null;
  status: "active" | "deprecated" | "archived";
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OntologyRelationType {
  id: string;
  schema_id: string;
  org_id: string;
  name: string;
  display_name?: string | null;
  description?: string | null;
  source_type: string;
  target_type: string;
  cardinality?: "one_to_one" | "one_to_many" | "many_to_many" | null;
  symmetric: boolean;
  transitive: boolean;
  inverse_relation_type?: string | null;
  fields_json: FieldDefinition[];
  extraction_hints?: string | null;
  default_confidence: number;
  review_policy: "always" | "low_confidence" | "never";
  /** Accepted relation match. Candidates remain in the proposal ledger. */
  semantic_match?: SemanticMatch | null;
  /** Datasource binding (null = extracted/authored). */
  backing?: RelationBacking | null;
  status: "active" | "deprecated" | "archived";
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OntologySchemaDetail extends OntologySchema {
  object_types: OntologyObjectType[];
  relation_types: OntologyRelationType[];
  series_bindings: OntologySeriesBinding[];
}

/** A generated read-only tool descriptor (from `listOntologyTools`). */
export interface OntologyToolDescriptor {
  name: string;
  description: string;
  schema_id: string;
  object_type: string;
  maps_to:
    | "search"
    | "object"
    | "object_context"
    | "related"
    | "structured_query";
  relation?: string;
  entry_role?: "source" | "target";
  far_type?: string;
  input_schema: Record<string, unknown>;
}

export interface CreateOntologySchemaRequest {
  name: string;
  description?: string;
}

export interface UpdateOntologySchemaRequest {
  name?: string;
  description?: string;
  semantic_validation_mode?: SemanticValidationAuthoringMode;
}

export interface OntologyObjectTypeInput {
  name: string;
  display_name?: string;
  description?: string;
  fields?: FieldDefinition[];
  required_fields?: string[];
  identity_fields?: string[];
  aliases?: string[];
  examples?: Record<string, unknown>[];
  extraction_hints?: string;
  default_confidence?: number;
  review_policy?: "always" | "low_confidence" | "never";
  /** Add, replace, or clear the object's accepted semantic match. */
  semantic_match?: SemanticMatch | null;
  /** Bind this object type to an external source (SQL). Omit for extracted/authored. */
  backing?: ObjectBacking | null;
}

export interface OntologyRelationTypeInput {
  name: string;
  display_name?: string;
  description?: string;
  source_type: string;
  target_type: string;
  cardinality?: "one_to_one" | "one_to_many" | "many_to_many";
  symmetric?: boolean;
  transitive?: boolean;
  inverse_relation_type?: string;
  fields?: FieldDefinition[];
  extraction_hints?: string;
  default_confidence?: number;
  review_policy?: "always" | "low_confidence" | "never";
  /** Add, replace, or clear the relation's accepted semantic match. */
  semantic_match?: SemanticMatch | null;
  /** Bind this relation to an FK column or M:M join table. Both endpoints must be sql-mapped. */
  backing?: RelationBacking | null;
}

/** Status: pending | approved | approval_required | rejected | applied | apply_failed. */
export interface OntologyProposal {
  id: string;
  org_id: string;
  schema_id: string;
  proposal_type: string;
  proposed_by_agent_id?: string | null;
  proposed_by_user_id?: string | null;
  extract_job_id?: string | null;
  source_uids: string[];
  source_scope_ids: string[];
  changes_json: {
    adds: Array<Record<string, unknown>>;
    updates: Array<Record<string, unknown>>;
    removes: Array<Record<string, unknown>>;
  };
  rationale?: string | null;
  confidence?: number | null;
  risk_level?: string | null;
  review_status: string;
  approval_uid?: string | null;
  proposed_node_uid?: string | null;
  applied_job_id?: string | null;
  /** Known result UID, including a partial result that needs reconciliation. */
  applied_uid?: string | null;
  applied_error?: string | null;
  /** A terminal execution failure; earlier graph changes may have committed. */
  applied_error_details?: OntologyApplyErrorDetails | null;
  apply_attempt_count: number;
  edited_by?: string | null;
  edited_at?: string | null;
  original_snapshot?: Record<string, unknown> | null;
  requires_manual_resolution: boolean;
  created_at: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
}

/** Proposal and apply failures share the safe terminal execution metadata. */
export type OntologyProposeErrorDetails = OntologyApplyErrorDetails;

export interface OntologyApplyErrorDetails {
  code: string;
  message: string;
  status: number;
  retriable: false;
}

export interface OntologyDuplicateAudit {
  schema_id: string;
  object_groups: Array<{
    object_type: string;
    identity_hash: string;
    canonical_uid: string;
    members: Array<{ uid: string; label: string; source_uids: string[] }>;
    conflicting_fields: string[];
    affected_edges: number;
    auto_merge_safe: boolean;
  }>;
  relation_groups: Array<{
    relation_type: string;
    identity_hash: string;
    canonical_uid: string;
    edge_uids: string[];
    from_uid: string;
    to_uid: string;
    auto_merge_safe: boolean;
  }>;
  objects_without_deterministic_identity: number;
  context_ambiguous_objects: number;
  repeatable_relations_skipped: number;
}

export interface ProposalEdits {
  canonical_name?: string;
  fields?: Record<string, unknown>;
  aliases?: string[];
}

export interface ProposeOntologySchemaRequest {
  description?: string;
  template_hint?:
    | "client_services"
    | "healthcare"
    | "supply_chain"
    | "research_intel"
    | "product_intelligence"
    | "investment_dealflow"
    | "custom";
  source_uids?: string[];
  source_documents?: Array<{ content: string; title?: string }>;
  target_use_case?: string;
  example_objects?: string[];
  example_queries?: string[];
  desired_workflows?: string[];
  parent_schema_id?: string;
}

export interface OntologyQueryRequest {
  query: string;
  schema_id: string;
  project_uid?: string;
  object_types?: string[];
  include_cognitive_context?: boolean;
  include_sources?: boolean;
  depth?: number;
  limit?: number;
}

export type OntologyPredicateOperator =
  | "eq"
  | "neq"
  | "in"
  | "contains"
  | "gte"
  | "lte"
  | "exists";

export interface OntologyQueryPredicate {
  field: string;
  op: OntologyPredicateOperator;
  value?: unknown;
}

export interface StructuredOntologyQueryRequest {
  schema_id: string;
  select: string;
  project_uid?: string;
  anchor?: {
    type: string;
    uid?: string;
    match?: { value: string; field?: string };
  };
  path?: Array<{
    relation: string;
    entry_role: "source" | "target";
  }>;
  where?: OntologyQueryPredicate[];
  include?: { provenance?: boolean; related?: string[] };
  page?: { limit?: number; offset?: number };
  aggregate?: {
    op: "count" | "customer_demand_rank" | "weighted_scorecard";
    group_by?: string;
    criteria?: Array<{
      field: string;
      weight: number;
      direction: "higher_is_better" | "lower_is_better";
    }>;
    missing?: "exclude_candidate" | "zero";
  };
}

export interface StructuredOntologyQueryResponse {
  plan: Record<string, unknown>;
  rows: Array<{ object: DomainObject; related?: Record<string, DomainObject[]> }>;
  relations: Array<{
    uid: string;
    relation: string;
    from_uid: string;
    to_uid: string;
    fields: unknown;
    leg_index?: number;
  }>;
  provenance: Array<{ node_uid: string; source_uid: string; text_span: string }>;
  aggregate?: unknown;
  total_count: number;
  total_count_exact: boolean;
  returned_count: number;
  has_more: boolean;
  coverage_complete: boolean;
  truncation_reasons: string[];
  diagnostics: string[];
  metrics: Record<string, unknown>;
}

export interface RelatedDomainObjectsRequest {
  schema_id: string;
  entry_type: string;
  uid: string;
  relation: string;
  entry_role: "source" | "target";
  far_type: string;
  where?: OntologyQueryPredicate[];
  include_provenance?: boolean;
  limit?: number;
  offset?: number;
  project_uid?: string;
}

export interface OntologyQueryResponse {
  objects: GraphNode[];
  relations: Array<{
    edge_uid: string | null;
    from_uid: string;
    to_uid: string;
    edge_type: string;
    traversal_role: string;
    depth: number;
  }>;
  cognitive_context: Record<
    string,
    Array<{
      uid: string;
      label: string;
      node_type: string;
      layer: string;
      depth: number;
    }>
  >;
  external_refs: unknown[];
  graph: {
    nodes: Array<{
      uid: string;
      label: string;
      node_type: string;
      layer: string;
      depth: number;
    }>;
    edges: Array<{
      edge_uid: string | null;
      from_uid: string;
      to_uid: string;
      edge_type: string;
      traversal_role: string;
      depth: number;
    }>;
  };
  provenance: Array<{ node_uid: string; source_uid: string; text_span: string }>;
  confidence: { overall: number };
  returned_count: number;
  has_more: boolean;
  seed_cap_hit: boolean;
  truncated?: Record<string, boolean>;
}

export interface LinkDomainObjectsRequest {
  from_uid: string;
  to_uid: string;
  relation_type: string;
  fields?: Record<string, unknown>;
  confidence?: number;
  agent_id?: string;
}

export interface CreateDomainObjectRequest {
  schema_id: string;
  object_type: string;
  canonical_name: string;
  fields?: Record<string, unknown>;
  aliases?: string[];
  identity?: Record<string, unknown>;
  confidence?: number;
  /** Skip the same-type + same-name guard. Schema identity is still enforced. */
  allow_duplicate?: boolean;
}

export interface UpdateDomainObjectRequest {
  canonical_name?: string;
  /** Field patch. Use `unset_fields` rather than null to remove a field. */
  fields?: Record<string, unknown>;
  unset_fields?: string[];
  /** Additive aliases; existing aliases and source provenance are preserved. */
  aliases?: string[];
  confidence?: number;
  /** Optimistic-concurrency guard from the current object's `version`. */
  expected_version: number;
  /** Human-readable reason retained in the ontology proposal audit ledger. */
  reason: string;
}

export interface DomainObjectMutationResponse {
  uid: string;
  proposal_id: string;
  /** Present on update responses. */
  version?: number;
}

export interface ExtractOntologyRequest {
  ontology_schema_id: string;
  source_uids: string[];
  mode?: "propose_only" | "respect_policies" | "force_auto_apply";
}

export type DomainObject = GraphNode;
export type DomainRelation = GraphEdge;
