const tokenLimit = 6;

type ReadEndpoint = (
  id: "rwa-detail" | "onchain-token-pools",
  params: Record<string, string | boolean>,
) => Promise<{ response: unknown; resultPath: string }>;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readNumber(value: unknown): number | null {
  const number =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) && number >= 0
    ? number
    : null;
}

function readSolanaTokens(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  return value.flatMap((item) => {
    const token = record(item);
    const mint = record(token.platforms).solana;
    if (
      typeof mint !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) ||
      seen.has(mint)
    ) {
      return [];
    }

    seen.add(mint);
    const issuer = record(token.issuer_details).name;
    return [
      {
        mint,
        name: typeof token.name === "string" ? token.name : mint,
        symbol: typeof token.symbol === "string" ? token.symbol : null,
        issuer: typeof issuer === "string" ? issuer : null,
      },
    ];
  });
}

function summarizePools(response: unknown, mint: string) {
  const { data } = record(response);
  if (!Array.isArray(data)) {
    throw new Error("CoinGecko returned an unexpected pool response.");
  }

  const tokenId = `solana_${mint}`;
  const pools = new Map<
    string,
    {
      address: string;
      name: string;
      priceUsd: number | null;
      reserveUsd: number | null;
      volume24hUsd: number | null;
    }
  >();
  for (const item of data) {
    const { attributes, relationships } = record(item);
    const pool = record(attributes);
    const links = record(relationships);
    const base = record(record(links.base_token).data).id === tokenId;
    const quote = record(record(links.quote_token).data).id === tokenId;
    if (
      (!base && !quote) ||
      typeof pool.address !== "string" ||
      !pool.address
    ) {
      continue;
    }
    pools.set(pool.address, {
      address: pool.address,
      name: typeof pool.name === "string" ? pool.name : pool.address,
      priceUsd:
        readNumber(pool.token_price_usd) ??
        readNumber(
          base ? pool.base_token_price_usd : pool.quote_token_price_usd,
        ),
      reserveUsd: readNumber(pool.reserve_in_usd),
      volume24hUsd: readNumber(record(pool.volume_usd).h24),
    });
  }

  const ranked = [...pools.values()].sort(
    (a, b) => (b.reserveUsd ?? -1) - (a.reserveUsd ?? -1),
  );
  const prices = ranked.flatMap(({ priceUsd, reserveUsd }) =>
    priceUsd !== null && priceUsd > 0 && reserveUsd !== null && reserveUsd > 0
      ? [priceUsd]
      : [],
  );
  const spreadPct =
    prices.length >= 2
      ? (Math.max(...prices) / Math.min(...prices) - 1) * 100
      : null;
  return {
    pools: ranked,
    pricedPoolCount: prices.length,
    spreadPct:
      spreadPct !== null && Number.isFinite(spreadPct) ? spreadPct : null,
  };
}

export async function compareSolanaRwa(id: string, read: ReadEndpoint) {
  const assetId = id.trim().toLowerCase();
  if (!assetId) {
    throw new Error("RWA ID is required.");
  }

  const detail = await read("rwa-detail", {
    id: assetId,
    tokens: true,
    tokenized_market_data: true,
  });
  const asset = record(detail.response);
  if (typeof asset.name !== "string") {
    throw new Error("CoinGecko returned an unexpected RWA response.");
  }

  const available = readSolanaTokens(asset.tokens);
  const tokens = [];
  for (const token of available.slice(0, tokenLimit)) {
    try {
      const result = await read("onchain-token-pools", {
        network: "solana",
        token_address: token.mint,
      });
      tokens.push({
        ...token,
        status: "ok" as const,
        ...summarizePools(result.response, token.mint),
        resultPath: result.resultPath,
      });
    } catch (error) {
      tokens.push({
        ...token,
        status: "error" as const,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const market = record(asset.tokenized_market_data);
  return {
    id: assetId,
    name: asset.name,
    capturedAt: new Date().toISOString(),
    aggregateTokenizedPriceUsd: readNumber(market.current_price),
    aggregateUpdatedAt:
      typeof market.last_updated === "string" ? market.last_updated : null,
    resultPath: detail.resultPath,
    availableTokenCount: available.length,
    tokens,
  };
}
