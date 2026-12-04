export type PricePoint = { timestamp: number; price: number };

export type PoolRow = {
  id: string;
  name: string;
  network: string;
  price: string;
  volume: string;
  liquidity: string;
};

export type TokenOverview = {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  supply: string | null;
  volume24hUsd: number | null;
  reserveUsd: number | null;
  lastTradeTimestamp: number | null;
};

export type OhlcvPoint = {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type TokenTradeRow = {
  id: string;
  timestamp: string;
  kind: string;
  volumeUsd: number | null;
  dex: string;
  poolAddress: string;
  walletAddress: string;
  anomalous: boolean | null;
};

export type TokenHolderRow = {
  rank: number;
  address: string;
  label: string;
  amount: string | null;
  percentage: number | null;
  valueUsd: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readNumericString(value: unknown): string | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (
    typeof value !== "string" ||
    value.trim() === "" ||
    !Number.isFinite(Number(value))
  ) {
    return null;
  }
  return value.trim();
}

export function formatUsd(
  value: number,
  compact = false,
  locale = "en-US",
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 2 : 4,
  }).format(value);
}

export function formatTokenPrice(value: number, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 12,
  }).format(value);
}

export function readTokenOverview(value: unknown): TokenOverview | null {
  if (!isRecord(value) || !isRecord(value.data)) {
    return null;
  }
  const attributes = value.data.attributes;
  if (!isRecord(attributes)) {
    return null;
  }
  const volume = isRecord(attributes.volume_usd)
    ? attributes.volume_usd.h24
    : null;
  return {
    address: readString(attributes.address),
    name: readString(attributes.name),
    symbol: readString(attributes.symbol),
    decimals: readNumber(attributes.decimals),
    priceUsd: readNumber(attributes.price_usd),
    marketCapUsd: readNumber(attributes.market_cap_usd),
    fdvUsd: readNumber(attributes.fdv_usd),
    supply: readNumericString(
      attributes.normalized_total_supply ?? attributes.total_supply,
    ),
    volume24hUsd: readNumber(volume),
    reserveUsd: readNumber(attributes.total_reserve_in_usd),
    lastTradeTimestamp: readNumber(attributes.last_trade_timestamp),
  };
}

export function readPriceSeries(value: unknown): PricePoint[] {
  if (!isRecord(value) || !Array.isArray(value.tokenized_prices)) {
    return [];
  }
  return value.tokenized_prices.flatMap((point: unknown) => {
    if (
      !Array.isArray(point) ||
      typeof point[0] !== "number" ||
      typeof point[1] !== "number" ||
      !Number.isFinite(point[0]) ||
      !Number.isFinite(point[1])
    ) {
      return [];
    }
    return [{ timestamp: point[0], price: point[1] }];
  });
}

export function readOhlcvSeries(value: unknown): OhlcvPoint[] {
  if (
    !isRecord(value) ||
    !isRecord(value.data) ||
    !isRecord(value.data.attributes) ||
    !Array.isArray(value.data.attributes.ohlcv_list)
  ) {
    return [];
  }
  return value.data.attributes.ohlcv_list
    .flatMap((rawPoint: unknown) => {
      if (!Array.isArray(rawPoint) || rawPoint.length < 6) {
        return [];
      }
      const [timestamp, open, high, low, close, volume] =
        rawPoint.map(readNumber);
      if (
        timestamp === null ||
        open === null ||
        high === null ||
        low === null ||
        close === null ||
        volume === null ||
        !Number.isFinite(new Date(timestamp * 1000).getTime())
      ) {
        return [];
      }
      return [{ timestamp, open, high, low, close, volume }];
    })
    .sort((left, right) => left.timestamp - right.timestamp);
}

export function readTokenTradeRows(value: unknown): TokenTradeRow[] {
  const responses = Array.isArray(value) ? value : [value];
  return responses.flatMap((response) => {
    if (!isRecord(response) || !Array.isArray(response.data)) {
      return [];
    }
    return response.data.flatMap((item: unknown, index: number) => {
      if (!isRecord(item) || !isRecord(item.attributes)) {
        return [];
      }
      const attributes = item.attributes;
      return [
        {
          id:
            typeof item.id === "string"
              ? item.id
              : `${readString(attributes.tx_hash)}-${index}`,
          timestamp: readString(attributes.block_timestamp),
          kind: readString(attributes.kind),
          volumeUsd: readNumber(attributes.volume_in_usd),
          dex: readString(attributes.pool_dex),
          poolAddress: readString(attributes.pool_address),
          walletAddress: readString(attributes.tx_from_address),
          anomalous:
            typeof attributes.is_anomalous === "boolean"
              ? attributes.is_anomalous
              : null,
        },
      ];
    });
  });
}

export function readNextCursor(value: unknown): string | null {
  if (
    !isRecord(value) ||
    !isRecord(value.meta) ||
    typeof value.meta.next_cursor !== "string" ||
    value.meta.next_cursor.length === 0
  ) {
    return null;
  }
  return value.meta.next_cursor;
}

export function readTokenHolderRows(value: unknown): TokenHolderRow[] {
  if (
    !isRecord(value) ||
    !isRecord(value.data) ||
    !isRecord(value.data.attributes) ||
    !Array.isArray(value.data.attributes.holders)
  ) {
    return [];
  }
  return value.data.attributes.holders.flatMap((item: unknown) => {
    if (!isRecord(item)) {
      return [];
    }
    const rank = readNumber(item.rank);
    const address = readString(item.address);
    if (rank === null || address.length === 0) {
      return [];
    }
    return [
      {
        rank,
        address,
        label: readString(item.label),
        amount: readNumericString(item.amount),
        percentage: readNumber(item.percentage),
        valueUsd: readNumber(item.value),
      },
    ];
  });
}

export function readTokenHoldersUpdatedAt(value: unknown): string | null {
  if (
    !isRecord(value) ||
    !isRecord(value.data) ||
    !isRecord(value.data.attributes) ||
    typeof value.data.attributes.last_updated_at !== "string"
  ) {
    return null;
  }
  return value.data.attributes.last_updated_at;
}

export function readPoolRows(value: unknown, locale = "en-US"): PoolRow[] {
  if (!isRecord(value)) {
    return [];
  }
  const source = Array.isArray(value.data)
    ? value.data
    : Array.isArray(value.included)
      ? value.included.filter(
          (item: unknown) => isRecord(item) && item.type === "pool",
        )
      : [];
  return source.flatMap((item: unknown) => {
    if (!isRecord(item) || !isRecord(item.attributes)) {
      return [];
    }
    const attributes = item.attributes;
    const relationships = isRecord(item.relationships)
      ? item.relationships
      : {};
    const network = isRecord(relationships.network)
      ? relationships.network
      : {};
    const networkData = isRecord(network.data) ? network.data : {};
    const volume = isRecord(attributes.volume_usd)
      ? attributes.volume_usd.h24
      : null;
    const formatPrice = (raw: unknown) => {
      const number = readNumber(raw);
      return number === null ? "—" : formatTokenPrice(number, locale);
    };
    const formatMoney = (raw: unknown) => {
      const number = readNumber(raw);
      return number === null ? "—" : formatUsd(number, true, locale);
    };
    const id =
      typeof item.id === "string" ? item.id : String(item.id ?? "pool");
    return [
      {
        id,
        name:
          typeof attributes.name === "string"
            ? attributes.name
            : String(item.id ?? "Pool"),
        network:
          typeof networkData.id === "string"
            ? networkData.id
            : id.includes("_")
              ? id.slice(0, id.indexOf("_"))
              : "—",
        price: formatPrice(attributes.base_token_price_usd),
        volume: formatMoney(volume ?? attributes.h24_volume_usd),
        liquidity: formatMoney(attributes.reserve_in_usd),
      },
    ];
  });
}
