import { expect, test } from "bun:test";
import { compareSolanaRwa } from "../src/utils/solana-rwa";

const mint = "So11111111111111111111111111111111111111112";
const secondMint = "11111111111111111111111111111111";

function pool(
  address: string,
  side: "base_token" | "quote_token",
  price: string,
  reserve: string | null,
  tokenMint = mint,
) {
  return {
    attributes: {
      address,
      [`${side}_price_usd`]: price,
      reserve_in_usd: reserve,
    },
    relationships: { [side]: { data: { id: `solana_${tokenMint}` } } },
  };
}

test("joins Solana mints to their own pools and keeps partial results", async () => {
  const requested: string[] = [];
  const result = await compareSolanaRwa(
    "  Apple ",
    async (endpoint, params) => {
      if (endpoint === "rwa-detail") {
        expect(params).toEqual({
          id: "apple",
          tokens: true,
          tokenized_market_data: true,
        });
        return {
          resultPath: "results/detail.json",
          response: {
            name: "Example asset",
            tokenized_market_data: { current_price: 123 },
            tokens: [
              { platforms: { ethereum: "0x1" } },
              {
                platforms: { solana: mint },
                issuer_details: { name: "First" },
              },
              { platforms: { solana: mint } },
              { platforms: { solana: secondMint } },
            ],
          },
        };
      }

      expect(params.network).toBe("solana");
      requested.push(String(params.token_address));
      if (params.token_address === secondMint) {
        throw new Error("API unavailable");
      }
      return {
        resultPath: "results/pools.json",
        response: {
          data: [
            pool("smaller", "quote_token", "125", "50"),
            pool("larger", "base_token", "100", "800"),
            pool("no-reserve", "base_token", "800", null),
            pool("other-mint", "base_token", "900", "900", secondMint),
          ],
        },
      };
    },
  );

  expect(requested).toEqual([mint, secondMint]);
  expect(result.aggregateTokenizedPriceUsd).toBe(123);
  expect(result.tokens[0]).toMatchObject({
    status: "ok",
    issuer: "First",
    spreadPct: 25,
    pricedPoolCount: 2,
    pools: [
      { address: "larger", priceUsd: 100 },
      { address: "smaller", priceUsd: 125 },
      { address: "no-reserve", reserveUsd: null },
    ],
  });
  expect(result.tokens[1]).toMatchObject({
    status: "error",
    message: "API unavailable",
  });
});

test("reports no comparison when only one priced pool has reserves", async () => {
  const result = await compareSolanaRwa("gold", async (endpoint) => ({
    resultPath: "results/example.json",
    response:
      endpoint === "rwa-detail"
        ? { name: "Example", tokens: [{ platforms: { solana: mint } }] }
        : { data: [pool("one", "base_token", "25", "10")] },
  }));
  expect(result.tokens[0]).toMatchObject({
    pricedPoolCount: 1,
    spreadPct: null,
  });
});
