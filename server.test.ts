import { describe, expect, it } from "bun:test";
import { createHandler } from "./server";

const jsonHeaders = { "content-type": "application/json" };

function makeRequest(body: Record<string, unknown>, method = "POST") {
  return new Request("http://localhost/generate", {
    method,
    headers: jsonHeaders,
    body: JSON.stringify(body),
  });
}

const mockRunQwen = async (prompt: string, systemRole: string, model: string) =>
  `mock-output:${prompt}:${systemRole}:${model}`;

describe("/generate API", () => {
  it("GET /health returns status ok and qwen availability flag", async () => {
    const handler = createHandler({
      qwenAvailable: false,
      runQwen: mockRunQwen,
    });
    const res = await handler(
      new Request("http://localhost/health", { method: "GET" }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.qwenAvailable).toBe(false);
  });

  it("returns 503 when qwen CLI is unavailable", async () => {
    const handler = createHandler({
      qwenAvailable: false,
      runQwen: mockRunQwen,
    });
    const res = await handler(makeRequest({ prompt: "hi" }));
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toContain("qwen CLI");
  });

  it("returns 400 when prompt is missing", async () => {
    const handler = createHandler({
      qwenAvailable: true,
      runQwen: mockRunQwen,
    });
    const res = await handler(makeRequest({ systemRole: "role" }));
    expect(res.status).toBe(400);
  });

  it("returns 200 with output and duration when request is valid", async () => {
    const handler = createHandler({
      qwenAvailable: true,
      runQwen: mockRunQwen,
    });
    const res = await handler(
      makeRequest({
        prompt: "test prompt",
        systemRole: "role",
        model: "qwen-code-v1",
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, any>;
    expect(body.prompt).toBe("test prompt");
    expect(body.model).toBe("qwen-code-v1");
    expect(typeof body.output).toBe("string");
    expect(typeof body.duration?.ms).toBe("number");
    expect(typeof body.duration?.desc).toBe("string");
  });
});
