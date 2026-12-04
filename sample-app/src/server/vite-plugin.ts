import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import {
  ApiResultSaveError,
  callCoinGecko,
  UpstreamApiError,
} from "./coingecko.js";
import {
  runMarketAgent,
  type AgentEvent,
  type AgentInput,
  type AgentProvider,
} from "./market-agent.js";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAgentProvider(value: unknown): value is AgentProvider {
  return (
    value === "openai" ||
    value === "openrouter" ||
    value === "anthropic" ||
    value === "gemini"
  );
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.byteLength;
    if (totalBytes > 1_000_000) {
      throw new Error("Request body exceeds the 1 MB limit.");
    }
    chunks.push(buffer);
  }
  if (chunks.length === 0) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(
  response: ServerResponse,
  statusCode: number,
  data: unknown,
): void {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(data));
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected server error.";
}

function hasSameOrigin(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (request.headers["sec-fetch-site"] === "cross-site") {
    return false;
  }
  if (!origin) {
    return true;
  }
  if (typeof origin !== "string" || !request.headers.host) {
    return false;
  }
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function validateAgentInput(body: unknown): AgentInput {
  if (!isRecord(body)) {
    throw new Error("Request body must be an object.");
  }
  if (!isAgentProvider(body.provider)) {
    throw new Error("Choose a supported model provider.");
  }
  for (const field of ["apiKey", "model", "question"] as const) {
    if (typeof body[field] !== "string" || body[field].trim().length === 0) {
      throw new Error(`${field} is required.`);
    }
  }
  if (
    typeof body.apiKey !== "string" ||
    body.apiKey.length > 500 ||
    typeof body.model !== "string" ||
    body.model.length > 120 ||
    typeof body.question !== "string" ||
    body.question.length > 4000
  ) {
    throw new Error("One or more agent inputs exceed the supported size.");
  }
  return {
    provider: body.provider,
    apiKey: body.apiKey,
    model: body.model,
    question: body.question,
    ...(typeof body.wallet === "string" ? { wallet: body.wallet } : {}),
    ...(typeof body.network === "string" ? { network: body.network } : {}),
  };
}

export function coingeckoServerPlugin(apiKey: string | undefined): Plugin {
  return {
    name: "sample-app-api-server",
    configureServer(server) {
      server.middlewares.use(
        "/api/coingecko",
        async (request, response, next) => {
          if (request.method !== "POST") {
            next();
            return;
          }
          if (!hasSameOrigin(request)) {
            sendJson(response, 403, {
              error: "Cross-origin API requests are not allowed.",
            });
            return;
          }
          const abortController = new AbortController();
          response.once("close", () => {
            if (!response.writableEnded) {
              abortController.abort();
            }
          });
          try {
            const body: unknown = await readJsonBody(request);
            if (!isRecord(body) || typeof body.endpointId !== "string") {
              throw new Error("endpointId is required.");
            }
            if (body.params !== undefined && !isRecord(body.params)) {
              throw new Error("params must be a JSON object.");
            }
            const result = await callCoinGecko(
              body.endpointId,
              body.params === undefined ? {} : body.params,
              apiKey,
              abortController.signal,
            );
            sendJson(response, 200, result);
          } catch (error) {
            if (response.destroyed) {
              return;
            }
            const statusCode =
              error instanceof UpstreamApiError
                ? error.statusCode
                : error instanceof ApiResultSaveError
                  ? 500
                  : 400;
            sendJson(response, statusCode, { error: getErrorMessage(error) });
          }
        },
      );

      server.middlewares.use("/api/agent", async (request, response, next) => {
        if (request.method !== "POST") {
          next();
          return;
        }
        if (!hasSameOrigin(request)) {
          sendJson(response, 403, {
            error: "Cross-origin API requests are not allowed.",
          });
          return;
        }
        let body: unknown;
        try {
          body = await readJsonBody(request);
          const input = validateAgentInput(body);
          const abortController = new AbortController();
          response.once("close", () => {
            if (!response.writableEnded) {
              abortController.abort();
            }
          });
          response.writeHead(200, {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            connection: "keep-alive",
            "x-accel-buffering": "no",
          });
          const emit = (event: AgentEvent) => {
            if (!response.destroyed) {
              response.write(`data: ${JSON.stringify(event)}\n\n`);
            }
          };
          try {
            await runMarketAgent(input, apiKey, emit, abortController.signal);
          } catch (error) {
            emit({ type: "error", message: getErrorMessage(error) });
          }
          if (!response.destroyed) {
            response.end();
          }
        } catch (error) {
          if (response.destroyed) {
            return;
          }
          if (!response.headersSent) {
            sendJson(response, 400, { error: getErrorMessage(error) });
          } else {
            response.end();
          }
        }
      });
    },
  };
}
