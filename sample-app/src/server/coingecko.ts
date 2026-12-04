import { saveApiResult } from "./save-api-result.js";
import {
  apiEndpoints,
  type ApiEndpoint,
} from "../../../sample/src/utils/api-endpoints.js";

const apiRoot = "https://pro-api.coingecko.com/api/v3";
const endpointsById = new Map(
  apiEndpoints.map((endpoint) => [endpoint.id, endpoint]),
);

export class UpstreamApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "UpstreamApiError";
    this.statusCode = statusCode;
  }
}

export class ApiResultSaveError extends Error {
  constructor(cause: unknown) {
    super("CoinGecko responded, but saving the result to results/ failed.", {
      cause,
    });
    this.name = "ApiResultSaveError";
  }
}

export type ApiParams = Record<string, unknown>;

export type ApiCallResult = {
  endpoint: ApiEndpoint;
  params: ApiParams;
  response: unknown;
  resultPath: string;
};

function isRecord(value: unknown): value is ApiParams {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function buildCoinGeckoUrl(endpointId: string, params: ApiParams): URL {
  const endpoint = endpointsById.get(endpointId);
  if (!endpoint) {
    throw new UpstreamApiError(`Unknown endpoint "${endpointId}".`, 404);
  }

  const pathParams = new Set<string>();
  const path = endpoint.path.replace(/\{([^}]+)\}/g, (_match, key: string) => {
    if (!Object.hasOwn(params, key)) {
      throw new Error(`Missing required path parameter "${key}".`);
    }

    const value = params[key];
    if (
      (typeof value !== "string" && typeof value !== "number") ||
      String(value).length === 0
    ) {
      throw new Error(
        `Path parameter "${key}" must be a non-empty string or number.`,
      );
    }

    pathParams.add(key);
    return encodeURIComponent(String(value));
  });

  const url = new URL(`${apiRoot}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (pathParams.has(key) || value === null || value === undefined) {
      continue;
    }

    const queryValue = Array.isArray(value)
      ? value.join(",")
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
    url.searchParams.set(key, queryValue);
  }

  return url;
}

/**
 * Executes only catalogued GET endpoints. The API key remains on the server,
 * and every successful response is written to the local results directory.
 */
export async function callCoinGecko(
  endpointId: string,
  params: ApiParams,
  apiKey: string | undefined,
  signal?: AbortSignal,
): Promise<ApiCallResult> {
  if (!apiKey) {
    throw new UpstreamApiError(
      "Set COINGECKO_PRO_API_KEY in sample-app/.env before calling the API.",
      503,
    );
  }

  if (!isRecord(params)) {
    throw new Error("API parameters must be a JSON object.");
  }

  const endpoint = endpointsById.get(endpointId);
  if (!endpoint) {
    throw new UpstreamApiError(`Unknown endpoint "${endpointId}".`, 404);
  }
  const url = buildCoinGeckoUrl(endpointId, params);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      signal: signal
        ? AbortSignal.any([AbortSignal.timeout(30_000), signal])
        : AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new UpstreamApiError("CoinGecko request timed out.", 504);
    }
    throw new UpstreamApiError("CoinGecko API could not be reached.", 502);
  }

  const responseText = await response.text();
  let data: unknown;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
  }

  if (!response.ok) {
    const message =
      isRecord(data) && typeof data.error === "string"
        ? data.error
        : `CoinGecko returned HTTP ${response.status}.`;
    throw new UpstreamApiError(message, response.status);
  }

  let resultPath: string;
  try {
    resultPath = await saveApiResult({
      name: endpoint.id,
      request: { method: "GET", endpoint: endpoint.path, params },
      response: data,
    });
  } catch (error) {
    throw new ApiResultSaveError(error);
  }
  return { endpoint, params, response: data, resultPath };
}
