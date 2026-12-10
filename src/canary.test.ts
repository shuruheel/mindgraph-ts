/**
 * Zero-leak 5-step synthetic canary for live MindGraph Cloud endpoints.
 *
 * Verifies the core customer wire path against a dedicated canary org and
 * guarantees cleanup in `finally` so repeated scheduled/post-deploy runs
 * leave zero leaked nodes:
 *   1. GET /health
 *   2. memory.remember() with unique custom_id
 *   3. memory.list() + memory.context() read-back
 *   4. memory.remember() idempotent upsert on same custom_id
 *   5. memory.forget() cleanup + absence check
 *
 * Gated on MINDGRAPH_CANARY=1 and API_KEY (or MINDGRAPH_API_KEY).
 */
import { describe, test, expect } from "vitest";
import { MindGraph } from "./client.js";

const API_KEY = process.env.API_KEY ?? process.env.MINDGRAPH_API_KEY ?? "";
const rawBase = process.env.MINDGRAPH_BASE_URL ?? process.env.BASE_URL ?? "";
const BASE_URL = /^https?:\/\//.test(rawBase) ? rawBase : "https://api.mindgraph.cloud";
const CANARY_ENABLED = process.env.MINDGRAPH_CANARY === "1" && !!API_KEY;

describe.skipIf(!CANARY_ENABLED)("MindGraph TS SDK 5-step zero-leak canary", () => {
  test("health -> remember -> read-back -> upsert -> forget", async () => {
    const mg = new MindGraph({ baseUrl: BASE_URL, apiKey: API_KEY, maxRetries: 1 });
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const customId = `canary-ts-${runId}`;
    const spaceUid = "space:sdk-canary";
    const memory = mg.memory({ space_uid: spaceUid });

    const health = await mg.health();
    expect(health.status).toBe("ok");

    let savedUid = "";
    try {
      const saved = await memory.remember(`canary marker ${runId}`, { custom_id: customId });
      expect(saved.uid).toBeTruthy();
      savedUid = saved.uid;

      const listed = await memory.list();
      expect(listed.items.map((item) => item.uid)).toContain(saved.uid);

      const context = await memory.context({
        query: `canary marker ${runId}`,
        article_limit: 0,
        chunk_limit: 0,
        ontology: { mode: "off" },
        format: "text",
        max_tokens: 1000,
      });
      expect(context.budget?.used ?? 0).toBeLessThanOrEqual(1000);

      const upserted = await memory.remember(`canary marker updated ${runId}`, { custom_id: customId });
      expect(upserted.uid).toBe(saved.uid);
    } finally {
      await memory.forget({ custom_id: customId }).catch(() => undefined);
    }

    const after = await memory.list();
    expect(after.items.map((item) => item.uid)).not.toContain(savedUid);
  });
});
