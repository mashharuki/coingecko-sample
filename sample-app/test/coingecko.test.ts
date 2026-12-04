import { describe, expect, it } from "bun:test";
import {
  buildCoinGeckoUrl,
  callCoinGecko,
  UpstreamApiError,
} from "../src/server/coingecko";

describe("CoinGecko request construction", () => {
  it("uses only the fixed Pro API origin and encodes path parameters", () => {
    const url = buildCoinGeckoUrl("rwa-detail", {
      id: "/../../other-host?key=value",
      vs_currency: "usd",
    });

    expect(url.origin).toBe("https://pro-api.coingecko.com");
    expect(url.pathname).toBe(
      "/api/v3/rwas/%2F..%2F..%2Fother-host%3Fkey%3Dvalue",
    );
    expect(url.searchParams.get("vs_currency")).toBe("usd");
  });

  it("rejects a missing required path parameter before making a request", () => {
    expect(() => buildCoinGeckoUrl("rwa-detail", {})).toThrow(
      'Missing required path parameter "id".',
    );
  });

  it("rejects endpoint IDs outside the shared catalog", async () => {
    try {
      await callCoinGecko("not-in-catalog", {}, "test-key");
      throw new Error("Expected an unknown endpoint to be rejected.");
    } catch (error) {
      if (!(error instanceof UpstreamApiError)) {
        throw error;
      }
      expect(error.statusCode).toBe(404);
    }
  });
});
