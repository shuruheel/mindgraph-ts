import { afterEach, describe, expect, test, vi } from "vitest";
import { MindGraph } from "./client.js";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("injectable fetch", () => {
  test("every request goes through the configured fetch, never the global", async () => {
    const global = vi.fn();
    vi.stubGlobal("fetch", global);
    const custom = vi.fn().mockResolvedValue(json({ uid: "n1", action: "inserted" }, 201));
    const client = new MindGraph({ baseUrl: "https://mg.example/", apiKey: "k", fetch: custom });

    await client.remember("hello", { custom_id: "obsidian:v:n#0" });

    expect(global).not.toHaveBeenCalled();
    expect(custom).toHaveBeenCalledTimes(1);
    const [url, init] = custom.mock.calls[0];
    expect(url).toBe("https://mg.example/memory/remember");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(JSON.parse(init.body as string)).toMatchObject({ text: "hello", custom_id: "obsidian:v:n#0" });
  });

  test("a timeout passes an AbortSignal to the configured fetch", async () => {
    const custom = vi.fn().mockResolvedValue(json({ status: "completed" }));
    const client = new MindGraph({ baseUrl: "https://mg.example", fetch: custom, timeoutMs: 5000 });

    await client.getJob("job-1");

    const [, init] = custom.mock.calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  test("document polling uses the configured fetch", async () => {
    const custom = vi
      .fn()
      .mockResolvedValue(json({ document_uid: "d1", processing_status: "completed", status: "completed" }));
    const client = new MindGraph({ baseUrl: "https://mg.example", fetch: custom });

    await client.waitForDocument("d1", { timeoutMs: 2000, intervalMs: 100 }).catch(() => undefined);

    expect(custom).toHaveBeenCalled();
    expect(custom.mock.calls.every(([url]) => String(url).startsWith("https://mg.example/"))).toBe(true);
  });

  test("without the option the global fetch is used, looked up at call time", async () => {
    const client = new MindGraph({ baseUrl: "https://mg.example" });
    const global = vi.fn().mockResolvedValue(json({ status: "completed" }));
    vi.stubGlobal("fetch", global);

    await client.getJob("job-1");

    expect(global).toHaveBeenCalledTimes(1);
  });
});
