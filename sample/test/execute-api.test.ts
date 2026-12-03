import { expect, test } from "bun:test";
import type { ApiEndpoint } from "../src/utils/api-endpoints";
import { prepareApiRequest } from "../src/utils/execute-api";

const endpoint: ApiEndpoint = {
  id: "coin-contract",
  category: "Coins",
  path: "/coins/{id}/contract/{contract_address}",
  description: "Test endpoint",
  docsUrl: "https://docs.coingecko.com/",
  availability: "All paid plans",
};

test("replaces encoded path parameters and keeps remaining values in query", () => {
  const request = prepareApiRequest(endpoint, {
    id: "bitcoin",
    contract_address: "0xabc/def",
    localization: false,
  });

  expect(request).toEqual({
    path: "/coins/bitcoin/contract/0xabc%2Fdef",
    query: { localization: false },
  });
});

test("reports a missing required path parameter", () => {
  expect(() => prepareApiRequest(endpoint, {})).toThrow(
    'Missing path parameter "id"',
  );
});
