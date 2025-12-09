import { exec } from "node:child_process";

type GenerateRequest = {
  prompt?: string;
  systemRole?: string;
  model?: string;
};

const HOST = process.env.HOST?.trim() || "0.0.0.0";
const ENV_PORT = Number.parseInt(process.env.PORT || "", 10);
const PORT = Number.isFinite(ENV_PORT) ? ENV_PORT : 8080;
const DEFAULT_SYSTEM_ROLE = process.env.SYSTEM_ROLE?.trim();
const DEFAULT_MODEL = process.env.MODEL?.trim() || "qwen-code-v1";
function checkQwenAvailable(): boolean {
  const result = Bun.spawnSync(["which", "qwen"]);
  return result.success;
}
const DEFAULT_QWEN_AVAILABLE = checkQwenAvailable();

function getClientIp(req: Request): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const ip = forwardedFor.split(",")[0]?.trim();
    if (ip) return ip;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

function logAccess({
  timeIso,
  ip,
  method,
  path,
  status,
  durationMs,
}: {
  timeIso: string;
  ip: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}) {
  console.log(
    `[access] ${timeIso} ${ip} ${method} ${path} ${status} ${Math.round(durationMs)}ms`,
  );
}

function formatDurationDesc(durationMs: number): string {
  const minutes = Math.floor(durationMs / 60_000);
  const seconds = Math.floor((durationMs % 60_000) / 1_000);
  const millis = durationMs - Math.floor(durationMs / 1_000) * 1_000;
  return `${minutes} menit ${seconds} detik ${millis.toFixed(3)} milidetik`;
}

function runQwenCode(
  prompt: string,
  systemRole: string,
  model = "qwen-code-v1",
): Promise<string> {
  return new Promise((resolve, reject) => {
    const combinedPrompt = `${systemRole}\n\nUser Prompt: ${prompt}`;
    const qwenCommand = `qwen -m ${model} "${combinedPrompt}"`;

    exec(qwenCommand, (error, stdout, stderr) => {
      if (error) {
        console.error(`[qwen] command failed: ${error.message}`);
        if (stderr) console.error(`[qwen] stderr: ${stderr}`);
        return reject(error);
      }

      if (stderr) console.warn(`[qwen] info: ${stderr.trim()}`);
      resolve(stdout);
    });
  });
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type HandlerDeps = {
  runQwen: typeof runQwenCode;
  qwenAvailable: boolean;
};

function createHandler(
  deps: Partial<HandlerDeps> = {},
): (req: Request) => Promise<Response> {
  const { runQwen, qwenAvailable } = {
    runQwen: runQwenCode,
    qwenAvailable: DEFAULT_QWEN_AVAILABLE,
    ...deps,
  };

  return async function handler(req: Request): Promise<Response> {
    const startedAt = performance.now();
    const ip = getClientIp(req);
    const url = new URL(req.url);
    const method = req.method;
    const path = url.pathname;
    let response: Response;
    try {
      if (method === "GET" && path === "/health") {
        response = jsonResponse(200, {
          status: "ok",
          qwenAvailable,
          host: HOST,
          port: PORT,
          defaultModel: DEFAULT_MODEL,
          defaultSystemRole: DEFAULT_SYSTEM_ROLE ?? null,
        });
        return response;
      }

      if (!qwenAvailable) {
        response = jsonResponse(503, {
          error:
            "qwen CLI tidak ditemukan. Instal qwen CLI dan pastikan tersedia di PATH.",
        });
        return response;
      }

      if (method !== "POST" || path !== "/generate") {
        response = jsonResponse(404, { error: "Not found" });
        return response;
      }

      let payload: GenerateRequest;
      try {
        payload = (await req.json()) as GenerateRequest;
      } catch {
        response = jsonResponse(400, { error: "Invalid JSON body" });
        return response;
      }

      const prompt = payload.prompt?.trim();
      const systemRole = (payload.systemRole ?? DEFAULT_SYSTEM_ROLE)?.trim();
      const model = (payload.model ?? DEFAULT_MODEL).trim();

      if (!prompt) {
        response = jsonResponse(400, {
          error: "prompt is required",
        });
        return response;
      }

      if (!systemRole) {
        response = jsonResponse(400, {
          error:
            "systemRole is required when no default SYSTEM_ROLE is configured",
        });
        return response;
      }

      const llmStartedAt = performance.now();

      try {
        const output = await runQwen(prompt, systemRole, model);
        const durationMs = performance.now() - llmStartedAt;
        response = jsonResponse(200, {
          prompt,
          model,
          output,
          duration: {
            ms: Math.round(durationMs),
            desc: formatDurationDesc(durationMs),
          },
        });
        return response;
      } catch (error) {
        response = jsonResponse(500, {
          error: "Failed to run qwen command",
          details: error instanceof Error ? error.message : String(error),
        });
        return response;
      }
    } catch (error) {
      console.error("[server] unexpected error", error);
      response = jsonResponse(500, { error: "Internal server error" });
      return response;
    } finally {
      const durationMs = performance.now() - startedAt;
      logAccess({
        timeIso: new Date().toISOString(),
        ip,
        method,
        path,
        status: response?.status ?? 500,
        durationMs,
      });
    }
  };
}

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  fetch: createHandler(),
});

console.log(`API server listening on http://${HOST}:${server.port}`);

export { createHandler, runQwenCode };
