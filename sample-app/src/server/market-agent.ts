import { callCoinGecko, type ApiParams } from "./coingecko.js";

type JsonRecord = Record<string, unknown>;

export type AgentProvider = "openai" | "openrouter" | "anthropic" | "gemini";

export type AgentInput = {
  provider: AgentProvider;
  apiKey: string;
  model: string;
  question: string;
  wallet?: string;
  network?: string;
};

export type AgentEvent =
  | { type: "thinking"; message: string }
  | { type: "tool-start"; callId: string; name: string; detail: string }
  | { type: "tool-done"; callId: string; name: string; resultPath: string }
  | { type: "tool-error"; callId: string; name: string; message: string }
  | { type: "token"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

type ToolCall = {
  id: string;
  name: string;
  input: ApiParams;
};

type ModelTurn = {
  assistantMessage: unknown;
  calls: ToolCall[];
  text: string;
};

const toolDefinitions = [
  {
    name: "get_market_overview",
    description:
      "Retrieve current global crypto market statistics and trending search items from CoinGecko.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_news",
    description:
      "Retrieve recent CoinGecko news, optionally filtered to one CoinGecko coin ID.",
    parameters: {
      type: "object",
      properties: { coin_id: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "get_wallet_holdings",
    description:
      "Retrieve priced token balances for a public EVM or Solana wallet. Networks in one call must belong to one VM family.",
    parameters: {
      type: "object",
      properties: {
        address: { type: "string" },
        networks: {
          type: "string",
          description: "For example solana, or eth,base for EVM.",
        },
      },
      required: ["address", "networks"],
      additionalProperties: false,
    },
  },
  {
    name: "get_wallet_pnl",
    description:
      "Retrieve realized and unrealized PnL for a public wallet on the specified network family.",
    parameters: {
      type: "object",
      properties: {
        address: { type: "string" },
        networks: { type: "string" },
      },
      required: ["address", "networks"],
      additionalProperties: false,
    },
  },
  {
    name: "get_coin_prices",
    description:
      "Retrieve current USD prices and 24-hour price changes for CoinGecko coin IDs.",
    parameters: {
      type: "object",
      properties: { coin_ids: { type: "array", items: { type: "string" } } },
      required: ["coin_ids"],
      additionalProperties: false,
    },
  },
  {
    name: "get_rwa_markets",
    description:
      "Retrieve current tokenized RWA market data ordered by market capitalization.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_rwa_price_history",
    description:
      "Retrieve up to 90 days of tokenized USD price history for one CoinGecko RWA ID, such as gold.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        days: { type: "string", description: "Number of days from 1 to 90." },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "screen_onchain_pools",
    description:
      "Retrieve onchain pools ranked by 24-hour volume, optionally filtered by network or tokenized-stock quote tokens.",
    parameters: {
      type: "object",
      properties: {
        networks: { type: "string" },
        rwa_stock_quote: { type: "boolean" },
      },
      additionalProperties: false,
    },
  },
];

const systemPrompt = `You are a CoinGecko market research assistant. Use the supplied tools for market information. Do not invent prices, volumes, balances, or PnL. Every numeric market fact in the final answer must cite one or more source call IDs using [c1] notation. Briefly state when data is unavailable. This is informational, not financial advice. Answer in the user's language.`;

function isRecord(value: unknown): value is ApiParams {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseToolInput(value: unknown): ApiParams {
  if (isRecord(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    if (isRecord(parsed)) {
      return parsed;
    }
  }
  throw new Error("The model returned invalid tool arguments.");
}

async function postStreaming(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  onData: (data: ApiParams) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.any([AbortSignal.timeout(90_000), signal]),
  });
  if (!response.ok) {
    const text = await response.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    const errorMessage =
      isRecord(data) &&
      isRecord(data.error) &&
      typeof data.error.message === "string"
        ? data.error.message
        : `Model provider returned HTTP ${response.status}.`;
    throw new Error(errorMessage);
  }
  if (!response.body) {
    throw new Error("The model provider returned an empty stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const dispatchFrame = (frame: string) => {
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") {
      return;
    }
    const parsed: unknown = JSON.parse(data);
    if (!isRecord(parsed)) {
      throw new Error("The model provider returned an invalid stream event.");
    }
    if (parsed.type === "error" || parsed.error) {
      const errorMessage =
        isRecord(parsed.error) && typeof parsed.error.message === "string"
          ? parsed.error.message
          : "The model provider returned a stream error.";
      throw new Error(errorMessage);
    }
    onData(parsed);
  };

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    buffer = buffer.replace(/\r\n/g, "\n");
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      dispatchFrame(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");
    }
    if (done) {
      if (buffer.trim()) {
        dispatchFrame(buffer);
      }
      break;
    }
  }
}

function parseOpenAiTurn(data: ApiParams): ModelTurn {
  const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  if (!isRecord(choice) || !isRecord(choice.message)) {
    throw new Error("The model provider returned no assistant message.");
  }
  const message = choice.message;
  const rawCalls: unknown[] = Array.isArray(message.tool_calls)
    ? message.tool_calls
    : [];
  const calls = rawCalls.flatMap((raw: unknown): ToolCall[] => {
    if (!isRecord(raw) || !isRecord(raw.function)) {
      return [];
    }
    return [
      {
        id: typeof raw.id === "string" ? raw.id : crypto.randomUUID(),
        name: String(raw.function.name ?? ""),
        input: parseToolInput(raw.function.arguments),
      },
    ];
  });
  return {
    assistantMessage: message,
    calls,
    text: typeof message.content === "string" ? message.content : "",
  };
}

function parseAnthropicTurn(data: ApiParams): ModelTurn {
  const content: unknown[] = Array.isArray(data.content) ? data.content : [];
  const calls = content.flatMap((block: unknown): ToolCall[] => {
    if (!isRecord(block) || block.type !== "tool_use") {
      return [];
    }
    return [
      {
        id: String(block.id ?? crypto.randomUUID()),
        name: String(block.name ?? ""),
        input: parseToolInput(block.input),
      },
    ];
  });
  const text = content
    .filter((block: unknown) => isRecord(block) && block.type === "text")
    .map((block: unknown) => (isRecord(block) ? String(block.text ?? "") : ""))
    .join("");
  return { assistantMessage: content, calls, text };
}

function parseGeminiTurn(data: ApiParams): ModelTurn {
  const candidates: unknown[] = Array.isArray(data.candidates)
    ? data.candidates
    : [];
  const first = candidates[0];
  const content =
    isRecord(first) && isRecord(first.content) ? first.content : {};
  const parts: unknown[] = Array.isArray(content.parts) ? content.parts : [];
  const calls = parts.flatMap((part: unknown): ToolCall[] => {
    if (!isRecord(part) || !isRecord(part.functionCall)) {
      return [];
    }
    return [
      {
        id: crypto.randomUUID(),
        name: String(part.functionCall.name ?? ""),
        input: parseToolInput(part.functionCall.args),
      },
    ];
  });
  const text = parts
    .filter((part: unknown) => isRecord(part) && typeof part.text === "string")
    .map((part: unknown) => (isRecord(part) ? String(part.text) : ""))
    .join("");
  return { assistantMessage: content, calls, text };
}

async function requestModel(
  input: AgentInput,
  history: unknown[],
  onToken: (text: string) => void,
  signal: AbortSignal,
): Promise<ModelTurn> {
  if (input.provider === "openai" || input.provider === "openrouter") {
    const url =
      input.provider === "openai"
        ? "https://api.openai.com/v1/chat/completions"
        : "https://openrouter.ai/api/v1/chat/completions";
    const assistantMessage: JsonRecord = {
      role: "assistant",
      content: null,
      tool_calls: [],
    };
    const toolCalls: JsonRecord[] = [];
    await postStreaming(
      url,
      { authorization: `Bearer ${input.apiKey}` },
      {
        model: input.model,
        max_completion_tokens: 1200,
        stream: true,
        messages: [{ role: "system", content: systemPrompt }, ...history],
        tools: toolDefinitions.map((tool) => ({
          type: "function",
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        })),
        tool_choice: "auto",
      },
      (data) => {
        const choices = Array.isArray(data.choices) ? data.choices : [];
        const choice = choices[0];
        const delta =
          isRecord(choice) && isRecord(choice.delta) ? choice.delta : {};
        if (typeof delta.content === "string") {
          assistantMessage.content =
            String(assistantMessage.content) + delta.content;
          onToken(delta.content);
        }
        if (!Array.isArray(delta.tool_calls)) {
          return;
        }
        for (const rawCall of delta.tool_calls) {
          if (!isRecord(rawCall) || typeof rawCall.index !== "number") {
            continue;
          }
          const current = toolCalls[rawCall.index] ?? {
            id: "",
            type: "function",
            function: { name: "", arguments: "" },
          };
          if (typeof rawCall.id === "string") {
            current.id = rawCall.id;
          }
          if (isRecord(rawCall.function)) {
            const fn = isRecord(current.function) ? current.function : {};
            if (typeof rawCall.function.name === "string") {
              fn.name = String(fn.name ?? "") + rawCall.function.name;
            }
            if (typeof rawCall.function.arguments === "string") {
              fn.arguments =
                String(fn.arguments ?? "") + rawCall.function.arguments;
            }
            current.function = fn;
          }
          toolCalls[rawCall.index] = current;
        }
      },
      signal,
    );
    assistantMessage.tool_calls = toolCalls;
    return parseOpenAiTurn({ choices: [{ message: assistantMessage }] });
  }

  if (input.provider === "anthropic") {
    const contentBlocks: JsonRecord[] = [];
    const inputJsonFragments = new Map<number, string>();
    await postStreaming(
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": input.apiKey,
        "anthropic-version": "2023-06-01",
      },
      {
        model: input.model,
        max_tokens: 1500,
        stream: true,
        system: systemPrompt,
        messages: history,
        tools: toolDefinitions.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.parameters,
        })),
      },
      (data) => {
        const index = typeof data.index === "number" ? data.index : -1;
        if (
          data.type === "content_block_start" &&
          index >= 0 &&
          isRecord(data.content_block)
        ) {
          contentBlocks[index] = data.content_block;
          return;
        }
        if (
          data.type !== "content_block_delta" ||
          index < 0 ||
          !isRecord(data.delta)
        ) {
          return;
        }
        const delta = data.delta;
        if (delta.type === "text_delta" && typeof delta.text === "string") {
          const block = contentBlocks[index] ?? { type: "text", text: "" };
          block.text = String(block.text ?? "") + delta.text;
          contentBlocks[index] = block;
          onToken(delta.text);
        } else if (
          delta.type === "input_json_delta" &&
          typeof delta.partial_json === "string"
        ) {
          inputJsonFragments.set(
            index,
            (inputJsonFragments.get(index) ?? "") + delta.partial_json,
          );
        }
      },
      signal,
    );
    for (const [index, fragment] of inputJsonFragments) {
      contentBlocks[index].input = JSON.parse(fragment);
    }
    return parseAnthropicTurn({ content: contentBlocks });
  }

  const modelPath = encodeURIComponent(input.model);
  const parts: JsonRecord[] = [];
  let generatedText = "";
  await postStreaming(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelPath}:streamGenerateContent?alt=sse`,
    { "x-goog-api-key": input.apiKey },
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: history,
      generationConfig: { maxOutputTokens: 1500 },
      tools: [
        {
          functionDeclarations: toolDefinitions.map((tool) => ({
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          })),
        },
      ],
    },
    (data) => {
      const candidates = Array.isArray(data.candidates) ? data.candidates : [];
      const candidate = candidates[0];
      const content =
        isRecord(candidate) && isRecord(candidate.content)
          ? candidate.content
          : {};
      const streamedParts: unknown[] = Array.isArray(content.parts)
        ? content.parts
        : [];
      for (const part of streamedParts) {
        if (!isRecord(part)) {
          continue;
        }
        if (typeof part.text === "string") {
          generatedText += part.text;
          onToken(part.text);
        } else if (isRecord(part.functionCall)) {
          parts.push(part);
        }
      }
    },
    signal,
  );
  if (generatedText) {
    parts.unshift({ text: generatedText });
  }
  return parseGeminiTurn({
    candidates: [{ content: { role: "model", parts } }],
  });
}

async function runTool(
  call: ToolCall,
  coinGeckoKey: string | undefined,
  emit: (event: AgentEvent) => void,
  nextCallId: () => string,
  signal: AbortSignal,
): Promise<{
  result: unknown;
  sources: Array<{ callId: string; path: string }>;
}> {
  const sources: Array<{ callId: string; path: string }> = [];
  const query = async (endpointId: string, params: ApiParams) => {
    const callId = nextCallId();
    emit({
      type: "tool-start",
      callId,
      name: endpointId,
      detail: `CoinGecko ${endpointId}`,
    });
    try {
      const result = await callCoinGecko(
        endpointId,
        params,
        coinGeckoKey,
        signal,
      );
      sources.push({ callId, path: result.resultPath });
      emit({
        type: "tool-done",
        callId,
        name: endpointId,
        resultPath: result.resultPath,
      });
      return result.response;
    } catch (error) {
      emit({
        type: "tool-error",
        callId,
        name: endpointId,
        message:
          error instanceof Error ? error.message : "CoinGecko request failed.",
      });
      throw error;
    }
  };

  switch (call.name) {
    case "get_market_overview": {
      const global = await query("global", {});
      const trending = await query("trending-search", {});
      return { result: { global, trending }, sources };
    }
    case "get_news": {
      const params: ApiParams = { per_page: 10, page: 1 };
      if (typeof call.input.coin_id === "string" && call.input.coin_id) {
        params.coin_id = call.input.coin_id;
      }
      const news = await query("news", params);
      return { result: news, sources };
    }
    case "get_wallet_holdings": {
      const address = call.input.address;
      const networks = call.input.networks;
      if (typeof address !== "string" || typeof networks !== "string") {
        throw new Error("Wallet tools require an address and networks string.");
      }
      const balances = await query("onchain-wallet-balances", {
        address,
        networks,
        per_page: 50,
      });
      return { result: balances, sources };
    }
    case "get_wallet_pnl": {
      const address = call.input.address;
      const networks = call.input.networks;
      if (typeof address !== "string" || typeof networks !== "string") {
        throw new Error("Wallet tools require an address and networks string.");
      }
      const pnl = await query("onchain-wallet-pnl", {
        address,
        networks,
        per_page: 30,
      });
      return { result: pnl, sources };
    }
    case "get_coin_prices": {
      const coinIds = call.input.coin_ids;
      if (
        !Array.isArray(coinIds) ||
        !coinIds.every((coinId) => typeof coinId === "string")
      ) {
        throw new Error("coin_ids must be an array of CoinGecko IDs.");
      }
      const prices = await query("simple-price", {
        ids: coinIds.slice(0, 20).join(","),
        vs_currencies: "usd",
        include_24hr_change: true,
      });
      return { result: prices, sources };
    }
    case "get_rwa_markets": {
      const markets = await query("rwas-markets", {
        order: "market_cap_desc",
        per_page: 10,
        page: 1,
        price_change_percentage: "24h,7d",
      });
      return { result: markets, sources };
    }
    case "get_rwa_price_history": {
      const id = call.input.id;
      if (typeof id !== "string" || id.length === 0 || id.length > 120) {
        throw new Error("An RWA ID of 1–120 characters is required.");
      }
      const rawDays = call.input.days;
      const days =
        typeof rawDays === "string" && /^\d+$/.test(rawDays)
          ? Math.min(Math.max(Number(rawDays), 1), 90)
          : 30;
      const chart = await query("rwa-market-chart", { id, days });
      return { result: chart, sources };
    }
    case "screen_onchain_pools": {
      const params: ApiParams = {
        sort: "h24_volume_usd_desc",
        include: "base_token,quote_token,network",
        page: 1,
      };
      if (
        typeof call.input.networks === "string" &&
        call.input.networks.length > 0
      ) {
        params.networks = call.input.networks.slice(0, 100);
      }
      if (call.input.rwa_stock_quote === true) {
        params.quote_token_preset = "rwa_stock";
      }
      const pools = await query("onchain-pools-megafilter", params);
      return { result: pools, sources };
    }
    default:
      throw new Error(`Unknown agent tool "${call.name}".`);
  }
}

function openAiToolResults(calls: ToolCall[], results: unknown[]): unknown[] {
  return calls.map((call, index) => ({
    role: "tool",
    tool_call_id: call.id,
    content: JSON.stringify(results[index]),
  }));
}

function anthropicToolResults(calls: ToolCall[], results: unknown[]): unknown {
  return {
    role: "user",
    content: calls.map((call, index) => ({
      type: "tool_result",
      tool_use_id: call.id,
      content: JSON.stringify(results[index]),
    })),
  };
}

function geminiToolResults(calls: ToolCall[], results: unknown[]): unknown {
  return {
    role: "user",
    parts: calls.map((call, index) => ({
      functionResponse: {
        name: call.name,
        response: { result: results[index] },
      },
    })),
  };
}

export async function runMarketAgent(
  input: AgentInput,
  coinGeckoKey: string | undefined,
  emit: (event: AgentEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const history: unknown[] = [{ role: "user", content: input.question }];
  let callNumber = 0;
  const nextCallId = () => {
    if (callNumber >= 8) {
      throw new Error("The agent reached the 8-request CoinGecko limit.");
    }
    return `c${++callNumber}`;
  };

  for (let turnNumber = 0; turnNumber < 6; turnNumber++) {
    emit({ type: "thinking", message: "モデルが応答を生成しています" });
    const turn = await requestModel(
      input,
      history,
      (text) => {
        emit({ type: "token", text });
      },
      signal,
    );
    if (turn.calls.length === 0) {
      if (!turn.text.trim()) {
        throw new Error("The model returned an empty response.");
      }
      emit({ type: "done" });
      return;
    }
    if (turn.calls.length > 4) {
      throw new Error("The model requested more than four tools in one turn.");
    }

    if (input.provider === "anthropic") {
      history.push({ role: "assistant", content: turn.assistantMessage });
    } else if (input.provider === "gemini") {
      history.push({ role: "model", content: turn.assistantMessage });
    } else {
      history.push(turn.assistantMessage);
    }

    const toolResults: unknown[] = [];
    for (const call of turn.calls) {
      const { result, sources } = await runTool(
        call,
        coinGeckoKey,
        emit,
        nextCallId,
        signal,
      );
      toolResults.push({ ...sources[0], sources, result });
    }

    if (input.provider === "anthropic") {
      history.push(anthropicToolResults(turn.calls, toolResults));
    } else if (input.provider === "gemini") {
      history.push(geminiToolResults(turn.calls, toolResults));
    } else {
      history.push(...openAiToolResults(turn.calls, toolResults));
    }
  }

  throw new Error(
    "The agent reached the tool-call limit without a final answer.",
  );
}
