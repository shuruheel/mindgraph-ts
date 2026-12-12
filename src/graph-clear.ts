import { MindGraphError } from "./errors.js";
import type { GraphClearJob } from "./types.js";

export function graphClearError(message: string, code: string, status = 0): MindGraphError {
  return new MindGraphError(message, status, { code, retriable: false });
}

/** Older servers may ignore background and run a synchronous clear. Require
 * the Cloud receipt endpoint before submitting, and never retry a lost POST. */
export function graphClearJob(
  response: unknown,
  status: 200 | 202,
  expectedOrg?: string,
  expectedId?: string,
  previousId?: string,
): GraphClearJob | null {
  const job = (response as { job?: GraphClearJob | null } | null)?.job;
  if (job === null && status === 200 && expectedId === undefined) return null;
  if (!job || typeof job.id !== "string" || !job.id ||
      typeof job.org_id !== "string" || !job.org_id ||
      !["running", "completed", "failed", "interrupted"].includes(job.status) ||
      typeof job.started_at !== "string" || !job.started_at ||
      !(job.finished_at === null || typeof job.finished_at === "string") ||
      !(job.error === null || typeof job.error === "string") ||
      !(job.result === null || (job.result?.cleared === true &&
        Number.isSafeInteger(job.result.nodes_removed) && job.result.nodes_removed >= 0 &&
        Number.isSafeInteger(job.result.edges_removed) && job.result.edges_removed >= 0 &&
        (job.result.embeddings_reconfigured === null || typeof job.result.embeddings_reconfigured === "boolean"))) ||
      (status === 202 && (job.status !== "running" || job.id === previousId)) ||
      (job.status === "running" && (job.finished_at !== null || job.result !== null || job.error !== null)) ||
      (job.status === "completed" && (!job.finished_at || job.error !== null ||
        !job.result || job.result.embeddings_reconfigured === false))) {
    throw graphClearError("Cannot verify graph clear receipt. Check status before taking further action.",
      "invalid_clear_receipt", status);
  }
  if ((expectedOrg !== undefined && job.org_id !== expectedOrg) ||
      (expectedId !== undefined && job.id !== expectedId)) {
    throw graphClearError("The latest clear belongs to another organization or job.",
      "clear_receipt_mismatch", status);
  }
  return job;
}
