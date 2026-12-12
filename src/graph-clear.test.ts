import { afterEach, describe, expect, it, vi } from "vitest";
import { MindGraph, type GraphClearJob } from "./index.js";

const client = new MindGraph({ baseUrl: "https://example.invalid", jwt: "owner", orgId: "a" });
const confirmation = { expected_org_id: "a", acknowledge_irreversible: true } as const;
const job: GraphClearJob = {
  id: "job1", org_id: "a", status: "running", started_at: "2026-12-01T10:00:00Z",
  finished_at: null, error: null, result: null,
};
const result = { cleared: true, nodes_removed: 5, edges_removed: 3, embeddings_reconfigured: true };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const mock = (...responses: (Response | Error)[]) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const next = responses.shift();
    if (next instanceof Error) throw next;
    if (!next) throw new Error("Unplanned request");
    return next;
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe("owner-confirmed Cloud graph clear", () => {
  it("checks support before one write, then verifies its receipt", async () => {
    const completed = { ...job, status: "completed", finished_at: "2026-12-01T10:01:00Z", result };
    const fetch = mock(json({ job: null }), json({ job }, 202), json({ job: completed }));
    const started = await client.startGraphClear(confirmation);
    expect(started).toEqual(job);
    expect(await client.getGraphClear(started)).toEqual(completed);
    expect(fetch.mock.calls.map(([url, init]) => [init.method, new URL(url).pathname])).toEqual([
      ["GET", "/v1/graph-clear"], ["POST", "/clear"], ["GET", "/v1/graph-clear"],
    ]);
    const write = fetch.mock.calls[1][1];
    expect(write.redirect).toBe("error");
    expect(write.headers).toMatchObject({ "X-MindGraph-Org": "a", Authorization: "Bearer owner" });
    expect(JSON.parse(write.body as string)).toEqual({ ...confirmation, background: true });
  });

  it("requires a real acknowledgement and matching org before any traffic", async () => {
    const fetch = mock();
    // @ts-expect-error Runtime callers must also opt in explicitly.
    await expect(client.startGraphClear({ ...confirmation, acknowledge_irreversible: false })).rejects.toThrow(TypeError);
    await expect(client.startGraphClear({ ...confirmation, expected_org_id: " " })).rejects.toThrow(TypeError);
    await expect(client.startGraphClear({ ...confirmation, expected_org_id: "b" })).rejects.toMatchObject({ code: "clear_org_mismatch" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    json({}, 404), json({}, 403), json({ job: null }, 202), json({}), new Response("html"),
    json({ job }), json({ job: { ...job, status: "interrupted", org_id: "b" } }),
    json({ job: { ...job, status: "completed", result: { ...result, nodes_removed: -1 } } }),
  ])("rejects unsupported, busy or unverifiable servers without writing (%#)", async (response) => {
    const fetch = mock(response);
    await expect(client.startGraphClear(confirmation)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].method).toBe("GET");
  });

  it.each([
    json({ job }, 200), json({ job: null }, 202), json({ job: { ...job, org_id: "b" } }, 202),
    json({ retriable: true }, 503), json({}, 403), json({}, 409),
    new Response("bad json", { status: 202 }), new Error("lost reply"),
  ])("never replays an unsuccessful or ambiguous POST (%#)", async (response) => {
    const fetch = mock(json({ job: null }), response);
    await expect(client.startGraphClear(confirmation)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    job, { ...job, id: "job2", result },
    { ...job, id: "job2", status: "completed", result, finished_at: "2026-12-01T10:01:00Z" },
  ])("requires a fresh running job on acceptance (%#)", async (accepted) => {
    const previous = { ...job, status: "completed", result, finished_at: "2026-12-01T10:01:00Z" };
    const fetch = mock(json({ job: previous }), json({ job: accepted }, 202));
    await expect(client.startGraphClear(confirmation)).rejects.toMatchObject({ code: "invalid_clear_receipt" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps partial failure information and detects a replaced or missing receipt", async () => {
    const failed = { ...job, status: "failed", error: "setup failed", result: { ...result, embeddings_reconfigured: false } };
    mock(json({ job: failed }), json({ job: { ...job, id: "other" } }), json({ job: null }), json({ job: null }));
    expect(await client.getGraphClear(job)).toEqual(failed);
    await expect(client.getGraphClear(job)).rejects.toMatchObject({ code: "clear_receipt_mismatch" });
    await expect(client.getGraphClear(job)).rejects.toMatchObject({ code: "invalid_clear_receipt" });
    expect(await client.getGraphClear()).toBeNull();
  });

  it("does not add Cloud acknowledgement to standalone requests", async () => {
    const fetch = mock(json(result));
    expect(await client.clearGraph()).toEqual(result);
    expect(fetch.mock.calls[0][1].body).toBe("{}");
  });
});
