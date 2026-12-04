export type FlatRecord = Record<string, unknown>;

const omittedFields = new Set([
  "description",
  "icon",
  "image",
  "large",
  "links",
  "logo",
  "small",
  "thumb",
  "thumbnail",
]);

const currencyFields =
  /(?:^|[_.])(?:usd|price|prices|market_cap|fdv|volume|total_volume|reserve|liquidity|ath|atl)(?:$|[_.])/i;
const percentageFields = /(?:percentage|percent)(?:$|[_.])/i;
const dateFields = /(?:date|time|timestamp|updated|_at)$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isScalar(
  value: unknown,
): value is string | number | boolean | null {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

export function flattenRecord(record: Record<string, unknown>): FlatRecord {
  const flattened: FlatRecord = {};

  function visit(value: unknown, path: string, depth: number) {
    if (isRecord(value)) {
      if (depth >= 5) {
        return;
      }
      for (const [key, nestedValue] of Object.entries(value)) {
        if (omittedFields.has(key.toLowerCase())) {
          continue;
        }
        visit(nestedValue, path ? `${path}.${key}` : key, depth + 1);
      }
      return;
    }

    if (Array.isArray(value)) {
      return;
    }
    if (typeof value === "string" && value.length > 200) {
      return;
    }
    flattened[path] = value;
  }

  visit(record, "", 0);
  return flattened;
}

export function getResponseColumns(
  records: Record<string, unknown>[],
): string[] {
  const columns = new Set<string>();
  for (const record of records) {
    for (const key of Object.keys(flattenRecord(record))) {
      columns.add(key);
    }
  }

  const priority = (path: string) => {
    const key = path.split(".").at(-1)?.toLowerCase() ?? path.toLowerCase();
    if (key === "name") return 0;
    if (key === "symbol") return 1;
    if (key.includes("price")) return 2;
    if (key.includes("market_cap") || key.includes("fdv")) return 3;
    if (key.includes("volume")) return 4;
    if (key.includes("percentage")) return 5;
    if (key === "id") return 6;
    return 7;
  };

  return [...columns].sort((a, b) => priority(a) - priority(b));
}

function isDateField(key: string): boolean {
  return dateFields.test(key.split(".").at(-1) ?? key);
}

function toDate(value: number | string): Date | null {
  if (typeof value === "number") {
    const timestamp = value > 100_000_000_000 ? value : value * 1000;
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : new Date(timestamp);
}

function getNumericValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (
    typeof value === "string" &&
    value.trim() !== "" &&
    /^-?\d+(?:\.\d+)?$/.test(value.trim())
  ) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function formatResponseValue(
  value: unknown,
  key: string,
  locale = "ja",
): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "はい" : "いいえ";
  }

  if (
    isDateField(key) &&
    (typeof value === "number" || typeof value === "string")
  ) {
    const date = toDate(value);
    if (date) {
      return date.toLocaleString(locale);
    }
  }

  const number = getNumericValue(value);
  if (number === null) {
    return String(value);
  }

  if (percentageFields.test(key)) {
    return `${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 2,
    }).format(number)}%`;
  }
  if (currencyFields.test(key)) {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      maximumSignificantDigits: 7,
    }).format(number);
  }
  return new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 7,
  }).format(number);
}

export function isNumericRows(value: unknown): value is number[][] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (row) =>
        Array.isArray(row) &&
        row.length >= 2 &&
        row.every((item) => typeof item === "number" && Number.isFinite(item)),
    )
  );
}

export function numericRowsToRecords(
  value: number[][],
  key: string,
): Record<string, number>[] {
  const width = Math.max(...value.map((row) => row.length));
  const metrics =
    /ohlc/i.test(key) && width >= 5
      ? ["open", "high", "low", "close", "volume"]
      : width === 2
        ? ["value"]
        : Array.from(
            { length: width - 1 },
            (_item, index) => `value_${index + 1}`,
          );
  return value.map((row) => {
    const record: Record<string, number> = { timestamp: row[0] };
    metrics.forEach((metric, index) => {
      const item = row[index + 1];
      if (item !== undefined) {
        record[metric] = item;
      }
    });
    return record;
  });
}
