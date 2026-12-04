import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { JsonValue } from "../src/components/JsonResult";
import {
  flattenRecord,
  formatResponseValue,
  numericRowsToRecords,
} from "../src/data/response-view";

describe("human-readable API response display", () => {
  it("flattens nested pool attributes and network identifiers", () => {
    expect(
      flattenRecord({
        attributes: {
          name: "TOKEN / USDC",
          base_token_price_usd: "1.25",
          image: "https://example.com/token.png",
        },
        relationships: { network: { data: { id: "base" } } },
      }),
    ).toEqual({
      "attributes.name": "TOKEN / USDC",
      "attributes.base_token_price_usd": "1.25",
      "relationships.network.data.id": "base",
    });
  });

  it("formats USD, percentages, and timestamps for Japanese readers", () => {
    expect(formatResponseValue(12345.6, "market_cap", "ja")).toContain(
      "12,345",
    );
    expect(
      formatResponseValue(-2.123, "price_change_percentage_24h", "ja"),
    ).toBe("-2.12%");
    expect(formatResponseValue(1_700_000_000_000, "timestamp", "ja")).not.toBe(
      "1700000000000",
    );
  });

  it("renders a readable table while keeping raw JSON collapsed", () => {
    const markup = renderToStaticMarkup(
      <JsonValue
        title="市場データ"
        value={[
          {
            id: "bitcoin",
            name: "Bitcoin",
            current_price: 12345.6,
            market_cap: 1000000,
          },
        ]}
      />,
    );

    expect(markup).toContain("<table");
    expect(markup).toContain("名称");
    expect(markup).toContain("現在価格");
    expect(markup).toContain("Bitcoin");
    expect(markup).toContain("<details");
    expect(markup).not.toContain("<details open");
    expect(markup).toContain("JSON元データを表示");
  });

  it("limits large record arrays to one page and shows the row range", () => {
    const records = Array.from({ length: 25 }, (_item, index) => ({
      id: `coin-${index + 1}`,
      name: `Coin ${index + 1}`,
    }));
    const markup = renderToStaticMarkup(
      <JsonValue title="コイン" value={records} />,
    );
    const tableBody = markup.match(/<tbody>(.*?)<\/tbody>/)?.[1] ?? "";

    expect(tableBody.match(/<tr/g)).toHaveLength(20);
    expect(markup).toContain("1–20 / 25 件");
    expect(markup).toContain("前へ");
    expect(markup).toContain("次へ");
  });

  it("recursively renders records when their fields contain nested arrays", () => {
    const markup = renderToStaticMarkup(
      <JsonValue
        title="プール"
        value={[{ tokens: [{ address: "0x123", symbol: "TOK" }] }]}
      />,
    );

    expect(markup).toContain("<table");
    expect(markup).toContain("0x123");
    expect(markup).toContain("TOK");
    expect(markup).not.toContain("<thead><tr></tr></thead>");
  });

  it("labels numeric time-series rows", () => {
    expect(
      numericRowsToRecords(
        [
          [1_700_000_000_000, 12.5],
          [1_700_003_600_000, 13],
        ],
        "prices",
      ),
    ).toEqual([
      { timestamp: 1_700_000_000_000, value: 12.5 },
      { timestamp: 1_700_003_600_000, value: 13 },
    ]);
  });
});
