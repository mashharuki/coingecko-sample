import {
  apiEndpoints,
  type ApiEndpoint,
} from "../../sample/src/utils/api-endpoints";
import i18n from "./i18n";

export { apiEndpoints };

export type ApiCallResult = {
  endpoint: ApiEndpoint;
  params: Record<string, unknown>;
  response: unknown;
  resultPath: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function executeApi(
  endpointId: string,
  params: Record<string, unknown>,
): Promise<ApiCallResult> {
  const response = await fetch("/api/coingecko", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpointId, params }),
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof result === "object" &&
      result !== null &&
      "error" in result &&
      typeof result.error === "string"
        ? result.error
        : i18n.t("api.httpFailure", { status: response.status });
    throw new Error(message);
  }
  const endpoint = apiEndpoints.find(
    (item) =>
      isRecord(result) &&
      isRecord(result.endpoint) &&
      item.id === result.endpoint.id,
  );
  if (
    !isRecord(result) ||
    !endpoint ||
    !isRecord(result.params) ||
    typeof result.resultPath !== "string" ||
    !("response" in result)
  ) {
    throw new Error(i18n.t("api.invalidResponse"));
  }
  return {
    endpoint,
    params: result.params,
    response: result.response,
    resultPath: result.resultPath,
  };
}

export type AgentEvent =
  | { type: "thinking"; message: string }
  | { type: "tool-start"; callId: string; name: string; detail: string }
  | { type: "tool-done"; callId: string; name: string; resultPath: string }
  | { type: "tool-error"; callId: string; name: string; message: string }
  | { type: "token"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

export type AgentRequest = {
  provider: "openai" | "openrouter" | "anthropic" | "gemini";
  apiKey: string;
  model: string;
  question: string;
  wallet?: string;
  network?: string;
};

function isAgentEvent(value: unknown): value is AgentEvent {
  if (!isRecord(value) || typeof value.type !== "string") {
    return false;
  }
  switch (value.type) {
    case "thinking":
    case "error":
      return typeof value.message === "string";
    case "token":
      return typeof value.text === "string";
    case "tool-start":
      return (
        typeof value.callId === "string" &&
        typeof value.name === "string" &&
        typeof value.detail === "string"
      );
    case "tool-done":
      return (
        typeof value.callId === "string" &&
        typeof value.name === "string" &&
        typeof value.resultPath === "string"
      );
    case "tool-error":
      return (
        typeof value.callId === "string" &&
        typeof value.name === "string" &&
        typeof value.message === "string"
      );
    case "done":
      return true;
    default:
      return false;
  }
}

export async function streamAgent(
  input: AgentRequest,
  onEvent: (event: AgentEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok || !response.body) {
    const result: unknown = await response.json().catch(() => null);
    const message =
      typeof result === "object" &&
      result !== null &&
      "error" in result &&
      typeof result.error === "string"
        ? result.error
        : i18n.t("api.agentHttpFailure", { status: response.status });
    throw new Error(message);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const line = frame.split("\n").find((part) => part.startsWith("data: "));
      if (!line) {
        continue;
      }
      const event: unknown = JSON.parse(line.slice(6));
      if (isAgentEvent(event)) {
        onEvent(event);
      }
    }
    if (done) {
      break;
    }
  }
}
