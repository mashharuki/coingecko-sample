import { describe, expect, it } from "bun:test";
import {
  readNextCursor,
  readOhlcvSeries,
  readPoolRows,
  readPriceSeries,
  readTokenHolderRows,
  readTokenHoldersUpdatedAt,
  readTokenOverview,
  readTokenTradeRows,
} from "../src/data/visualization-data";

describe("market data display adapters", () => {
  it("reads only valid tokenized RWA price points", () => {
    expect(
      readPriceSeries({
        tokenized_prices: [
          [1_700_000_000_000, 2_310.5],
          [1_700_003_600_000, 2_315],
          ["invalid", 3],
        ],
      }),
    ).toEqual([
      { timestamp: 1_700_000_000_000, price: 2_310.5 },
      { timestamp: 1_700_003_600_000, price: 2_315 },
    ]);
  });

  it("maps pool volume, liquidity, and network from the documented API shape", () => {
    const [pool] = readPoolRows({
      data: [
        {
          id: "base_0x123",
          attributes: {
            name: "TOKEN / USDC",
            base_token_price_usd: "1.25",
            volume_usd: { h24: "12000" },
            reserve_in_usd: "48000",
          },
          relationships: { network: { data: { id: "base" } } },
        },
      ],
    });

    expect(pool).toMatchObject({
      id: "base_0x123",
      name: "TOKEN / USDC",
      network: "base",
      price: "$1.25",
    });
    expect(pool.volume).not.toBe("—");
    expect(pool.liquidity).not.toBe("—");
  });

  it("reads token overview values and preserves unavailable market cap", () => {
    expect(
      readTokenOverview({
        data: {
          attributes: {
            address: "0xtoken",
            name: "Example Token",
            symbol: "EXT",
            decimals: 18,
            price_usd: "0.125",
            market_cap_usd: null,
            fdv_usd: "125000",
            normalized_total_supply: "1000000",
            volume_usd: { h24: "12000" },
            total_reserve_in_usd: "48000",
            last_trade_timestamp: "1700000000",
          },
        },
      }),
    ).toEqual({
      address: "0xtoken",
      name: "Example Token",
      symbol: "EXT",
      decimals: 18,
      priceUsd: 0.125,
      marketCapUsd: null,
      fdvUsd: 125000,
      supply: "1000000",
      volume24hUsd: 12000,
      reserveUsd: 48000,
      lastTradeTimestamp: 1700000000,
    });
    expect(readTokenOverview({ data: {} })).toBeNull();
  });

  it("reads OHLCV tuples, sorts them by time, and skips malformed values", () => {
    expect(
      readOhlcvSeries({
        data: {
          attributes: {
            ohlcv_list: [
              [1_700_086_400, "2", "3", "1", "2.5", "200"],
              [1_700_000_000, 1, 2, 0.5, 1.5, 100],
              [1_700_172_800, "invalid", 3, 1, 2, 300],
            ],
          },
        },
      }),
    ).toEqual([
      {
        timestamp: 1_700_000_000,
        open: 1,
        high: 2,
        low: 0.5,
        close: 1.5,
        volume: 100,
      },
      {
        timestamp: 1_700_086_400,
        open: 2,
        high: 3,
        low: 1,
        close: 2.5,
        volume: 200,
      },
    ]);
  });

  it("reads trade pages and exposes only a valid next cursor", () => {
    const page = {
      data: [
        {
          id: "trade-1",
          attributes: {
            block_timestamp: "2025-01-02T03:04:05Z",
            kind: "buy",
            volume_in_usd: "125.5",
            pool_dex: "uniswap",
            pool_address: "0xpool",
            tx_from_address: "0xwallet",
            is_anomalous: false,
          },
        },
        { id: "invalid", attributes: null },
      ],
      meta: { next_cursor: "cursor-2" },
    };

    expect(readTokenTradeRows([page])).toEqual([
      {
        id: "trade-1",
        timestamp: "2025-01-02T03:04:05Z",
        kind: "buy",
        volumeUsd: 125.5,
        dex: "uniswap",
        poolAddress: "0xpool",
        walletAddress: "0xwallet",
        anomalous: false,
      },
    ]);
    expect(readNextCursor(page)).toBe("cursor-2");
    expect(readNextCursor({ meta: { next_cursor: null } })).toBeNull();
  });

  it("reads top holders and their provider update timestamp", () => {
    const response = {
      data: {
        attributes: {
          last_updated_at: "2025-01-02T03:04:05Z",
          holders: [
            {
              rank: 1,
              address: "0xholder",
              label: null,
              amount: "250",
              percentage: "25.5",
              value: "500",
            },
            { rank: "invalid", address: "0xignored" },
          ],
        },
      },
    };

    expect(readTokenHolderRows(response)).toEqual([
      {
        rank: 1,
        address: "0xholder",
        label: "",
        amount: "250",
        percentage: 25.5,
        valueUsd: 500,
      },
    ]);
    expect(readTokenHoldersUpdatedAt(response)).toBe("2025-01-02T03:04:05Z");
  });

  it("reads top pools included with token data", () => {
    const [pool] = readPoolRows({
      data: { id: "base_0xtoken" },
      included: [
        {
          id: "base_0xpool",
          type: "pool",
          attributes: {
            name: "EXT / USDC",
            base_token_price_usd: "0.00000012",
            volume_usd: { h24: "12000" },
            reserve_in_usd: "48000",
          },
        },
        { id: "base_0xtoken", type: "token", attributes: {} },
      ],
    });

    expect(pool).toMatchObject({
      id: "base_0xpool",
      name: "EXT / USDC",
      network: "base",
      price: "$0.00000012",
    });
  });
});
