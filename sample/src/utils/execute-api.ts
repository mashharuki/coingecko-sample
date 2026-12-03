import { client } from "../lib/sdk";
import type { ApiEndpoint } from "./api-endpoints";
import { saveApiResult } from "./save-api-result";

export type ApiParams = Record<string, unknown>;

/**
 * JSONで渡されたパラメータからURLパスとqueryを組み立てます。
 * {id}などのパス項目はURLエンコードしてパスへ埋め込み、queryからは除外します。
 */
export function prepareApiRequest(
  endpoint: ApiEndpoint,
  params: ApiParams,
): { path: string; query: ApiParams } {
  const pathParams = new Set<string>();
  const path = endpoint.path.replace(
    /\{([^}]+)\}/g,
    (_placeholder, key: string) => {
      if (!Object.hasOwn(params, key)) {
        throw new Error(
          `Missing path parameter "${key}". Add it to the JSON parameters.`,
        );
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
    },
  );

  const query = Object.fromEntries(
    Object.entries(params).filter(([key]) => !pathParams.has(key)),
  );

  return { path, query };
}

/**
 * Proクライアントで1エンドポイントを呼び出し、成功したレスポンスを保存します。
 * 一括実行ではなく1リクエストずつにすることで、意図しないクレジット消費を防ぎます。
 */
export async function executeApiEndpoint(
  endpoint: ApiEndpoint,
  params: ApiParams,
): Promise<{ response: unknown; resultPath: string }> {
  if (!client.proAPIKey) {
    throw new Error(
      "COINGECKO_PRO_API_KEY is not set. Add your Pro API key to sample/.env.",
    );
  }

  const { path, query } = prepareApiRequest(endpoint, params);
  const response = await client.get<unknown>(path, { query });
  const resultPath = await saveApiResult({
    name: endpoint.id,
    request: {
      method: "GET",
      endpoint: endpoint.path,
      params,
    },
    response,
  });

  return { response, resultPath };
}
