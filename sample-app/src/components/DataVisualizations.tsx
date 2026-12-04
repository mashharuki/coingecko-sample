import { useState } from "react";
import type { ApiCallResult } from "../api";
import {
  formatTokenPrice,
  formatUsd,
  readOhlcvSeries,
  readPoolRows,
  readPriceSeries,
  readTokenHolderRows,
  readTokenHoldersUpdatedAt,
  readTokenOverview,
  readTokenTradeRows,
} from "../data/visualization-data";
import { useTranslation } from "../i18n";
import { JsonValue, RawJsonDetails } from "./JsonResult";

function ResultHeader({
  title,
  resultPath,
}: {
  title: string;
  resultPath?: string;
}) {
  return (
    <div className="result-header">
      <h2>{title}</h2>
      {resultPath && <span className="result-file">{resultPath}</span>}
    </div>
  );
}

function ResultError({ message }: { message: string }) {
  return (
    <p className="error-message" role="alert">
      {message}
    </p>
  );
}

function formatTokenAmount(value: string, locale: string): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    return value;
  }
  const integer = BigInt(`${match[1]}${match[2]}`).toLocaleString(locale);
  const fraction = match[3]?.slice(0, 8).replace(/0+$/, "");
  const decimal =
    new Intl.NumberFormat(locale)
      .formatToParts(1.1)
      .find((part) => part.type === "decimal")?.value ?? ".";
  return fraction ? `${integer}${decimal}${fraction}` : integer;
}

function formatDateTime(value: string, locale: string): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function formatUnixDateTime(value: number, locale: string): string {
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function RwaPriceChart({ result }: { result: ApiCallResult | null }) {
  const { t, i18n } = useTranslation();
  if (!result) {
    return null;
  }

  const points = readPriceSeries(result.response);
  if (points.length < 2) {
    return (
      <section className="result-panel">
        <div className="result-header">
          <h2>{t("result.rwaTokenizedPrice")}</h2>
          <span className="result-file">{result.resultPath}</span>
        </div>
        <p className="empty-data">{t("result.insufficientPricePoints")}</p>
      </section>
    );
  }

  const width = 800;
  const height = 250;
  const padding = { top: 16, right: 24, bottom: 30, left: 76 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const minTime = points[0].timestamp;
  const maxTime = points[points.length - 1].timestamp;
  const prices = points.map((point) => point.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice || Math.abs(maxPrice) * 0.02 || 1;
  const coordinates = points.map((point) => ({
    x:
      padding.left +
      ((point.timestamp - minTime) / Math.max(maxTime - minTime, 1)) *
        plotWidth,
    y: padding.top + (1 - (point.price - minPrice) / range) * plotHeight,
  }));
  const path = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  const firstPrice = points[0].price;
  const latestPrice = points[points.length - 1].price;
  const change =
    firstPrice === 0 ? null : ((latestPrice - firstPrice) / firstPrice) * 100;
  const latestDate = new Date(
    points[points.length - 1].timestamp,
  ).toLocaleDateString(i18n.language);

  return (
    <section className="result-panel chart-panel">
      <div className="result-header">
        <h2>{t("result.rwaTokenizedPriceUsd")}</h2>
        <span className="result-file">{result.resultPath}</span>
      </div>
      <div className="chart-summary">
        <strong>{formatUsd(latestPrice, false, i18n.language)}</strong>
        {change !== null && (
          <span>
            {t("result.rangeChange")} {change >= 0 ? "+" : ""}
            {change.toFixed(2)}%
          </span>
        )}
        <time
          dateTime={new Date(points[points.length - 1].timestamp).toISOString()}
        >
          {latestDate}
        </time>
      </div>
      <div className="chart-scroll">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("result.chartAria")}
          preserveAspectRatio="none"
        >
          {[0, 0.5, 1].map((fraction) => {
            const y = padding.top + plotHeight * fraction;
            const value = maxPrice - range * fraction;
            return (
              <g key={fraction}>
                <line
                  x1={padding.left}
                  x2={width - padding.right}
                  y1={y}
                  y2={y}
                  className="chart-gridline"
                />
                <text x={padding.left - 10} y={y + 4} textAnchor="end">
                  {formatUsd(value, true, i18n.language)}
                </text>
              </g>
            );
          })}
          <path d={path} className="chart-line" />
          <circle
            cx={coordinates[coordinates.length - 1].x}
            cy={coordinates[coordinates.length - 1].y}
            r="4"
            className="chart-point"
          />
        </svg>
      </div>
    </section>
  );
}

export function PoolResults({ result }: { result: ApiCallResult | null }) {
  const { t, i18n } = useTranslation();
  if (!result) {
    return null;
  }
  const rows = readPoolRows(result.response, i18n.language);
  if (rows.length === 0) {
    return (
      <JsonValue
        value={result.response}
        title={t("result.poolResults")}
        resultPath={result.resultPath}
      />
    );
  }

  return (
    <section className="result-panel">
      <div className="result-header">
        <h2>{t("result.poolResults")}</h2>
        <span className="result-file">{result.resultPath}</span>
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t("result.pool")}</th>
              <th scope="col">{t("result.network")}</th>
              <th scope="col">{t("result.basePrice")}</th>
              <th scope="col">{t("result.volume24h")}</th>
              <th scope="col">{t("result.liquidity")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                <td>{row.network}</td>
                <td>{row.price}</td>
                <td>{row.volume}</td>
                <td>{row.liquidity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TokenOverviewResult({
  result,
  error,
}: {
  result: ApiCallResult | null;
  error: string | null;
}) {
  const { t, i18n } = useTranslation();
  const overview = result ? readTokenOverview(result.response) : null;
  const pools = result ? readPoolRows(result.response, i18n.language) : [];

  if (!result && !error) {
    return null;
  }

  return (
    <section className="result-panel">
      <ResultHeader
        title={t("screener.tokenOverview")}
        resultPath={result?.resultPath}
      />
      {error ? (
        <div className="result-stack c--tokenResearch_content">
          <ResultError message={error} />
        </div>
      ) : overview ? (
        <div className="result-stack c--tokenResearch_content">
          <div className="table-scroll">
            <table className="data-table">
              <tbody>
                <tr>
                  <th scope="row">{t("screener.token")}</th>
                  <td>
                    {overview.name} ({overview.symbol})
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.tokenAddress")}</th>
                  <td>{overview.address || "—"}</td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.decimals")}</th>
                  <td>{overview.decimals ?? "—"}</td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.tokenPrice")}</th>
                  <td>
                    {overview.priceUsd === null
                      ? "—"
                      : formatTokenPrice(overview.priceUsd, i18n.language)}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.marketCap")}</th>
                  <td>
                    {overview.marketCapUsd === null
                      ? "—"
                      : formatUsd(overview.marketCapUsd, true, i18n.language)}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.fdv")}</th>
                  <td>
                    {overview.fdvUsd === null
                      ? "—"
                      : formatUsd(overview.fdvUsd, true, i18n.language)}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.volume24h")}</th>
                  <td>
                    {overview.volume24hUsd === null
                      ? "—"
                      : formatUsd(overview.volume24hUsd, true, i18n.language)}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.totalReserve")}</th>
                  <td>
                    {overview.reserveUsd === null
                      ? "—"
                      : formatUsd(overview.reserveUsd, true, i18n.language)}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("screener.totalSupply")}</th>
                  <td>
                    {overview.supply === null
                      ? "—"
                      : formatTokenAmount(overview.supply, i18n.language)}
                  </td>
                </tr>
                {overview.lastTradeTimestamp !== null && (
                  <tr>
                    <th scope="row">{t("screener.latestTradeAt")}</th>
                    <td>
                      {formatUnixDateTime(
                        overview.lastTradeTimestamp,
                        i18n.language,
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="field-help c--tokenResearch_note">
            {t("screener.marketCapNote")}
          </p>
          <p className="field-help c--tokenResearch_note">
            {t("screener.reserveNote")}
          </p>
          {pools.length > 0 && (
            <>
              <h3 className="c--tokenResearch_subheading">
                {t("screener.topPools")}
              </h3>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("result.pool")}</th>
                      <th scope="col">{t("result.basePrice")}</th>
                      <th scope="col">{t("result.volume24h")}</th>
                      <th scope="col">{t("result.liquidity")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pools.map((pool) => (
                      <tr key={pool.id}>
                        <th scope="row">{pool.name}</th>
                        <td>{pool.price}</td>
                        <td>{pool.volume}</td>
                        <td>{pool.liquidity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <RawJsonDetails value={result?.response} />
        </div>
      ) : (
        <div className="c--tokenResearch_content">
          <p className="empty-data">{t("data.empty")}</p>
          {result && <RawJsonDetails value={result.response} />}
        </div>
      )}
    </section>
  );
}

export function TokenOhlcvResult({
  result,
  error,
}: {
  result: ApiCallResult | null;
  error: string | null;
}) {
  const { t, i18n } = useTranslation();
  const points = result ? readOhlcvSeries(result.response) : [];

  if (!result && !error) {
    return null;
  }

  if (error) {
    return (
      <section className="result-panel">
        <ResultHeader
          title={t("screener.ohlcv")}
          resultPath={result?.resultPath}
        />
        <div className="result-stack c--tokenResearch_content">
          <ResultError message={error} />
        </div>
      </section>
    );
  }

  const width = 800;
  const height = 250;
  const padding = { top: 16, right: 24, bottom: 30, left: 76 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const prices = points.map((point) => point.close);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice || Math.abs(maxPrice) * 0.02 || 1;
  const coordinates = points.map((point, index) => ({
    x: padding.left + (index / Math.max(points.length - 1, 1)) * plotWidth,
    y: padding.top + (1 - (point.close - minPrice) / range) * plotHeight,
  }));
  const path = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  const firstPoint = points[0];
  const latestPoint = points[points.length - 1];
  const change =
    firstPoint && firstPoint.close !== 0 && latestPoint
      ? ((latestPoint.close - firstPoint.close) / firstPoint.close) * 100
      : null;
  const latestDate = latestPoint
    ? formatUnixDateTime(latestPoint.timestamp, i18n.language)
    : "—";

  return (
    <section className="result-panel chart-panel">
      <ResultHeader
        title={t("screener.ohlcv")}
        resultPath={result?.resultPath}
      />
      {points.length < 2 ? (
        <p className="empty-data">{t("screener.insufficientOhlcv")}</p>
      ) : (
        <>
          <p className="field-help c--tokenResearch_note">
            {t("screener.ohlcvSourceNote")}
          </p>
          <div className="chart-summary">
            <strong>
              {formatTokenPrice(latestPoint.close, i18n.language)}
            </strong>
            {change !== null && (
              <span>
                {t("result.rangeChange")} {change >= 0 ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            )}
            <time
              dateTime={new Date(latestPoint.timestamp * 1000).toISOString()}
            >
              {latestDate}
            </time>
            <span>
              {t("screener.lastDayVolume")}{" "}
              {formatUsd(latestPoint.volume, true, i18n.language)}
            </span>
          </div>
          <div className="chart-scroll">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={t("screener.ohlcvAria")}
              preserveAspectRatio="none"
            >
              {[0, 0.5, 1].map((fraction) => {
                const y = padding.top + plotHeight * fraction;
                const value = maxPrice - range * fraction;
                return (
                  <g key={fraction}>
                    <line
                      x1={padding.left}
                      x2={width - padding.right}
                      y1={y}
                      y2={y}
                      className="chart-gridline"
                    />
                    <text x={padding.left - 10} y={y + 4} textAnchor="end">
                      {formatTokenPrice(value, i18n.language)}
                    </text>
                  </g>
                );
              })}
              <path d={path} className="chart-line" />
              <circle
                cx={coordinates[coordinates.length - 1].x}
                cy={coordinates[coordinates.length - 1].y}
                r="4"
                className="chart-point"
              />
            </svg>
          </div>
        </>
      )}
      {result && (
        <div className="c--tokenResearch_content">
          <RawJsonDetails value={result.response} />
        </div>
      )}
    </section>
  );
}

export function TokenTradesResult({
  results,
  error,
  cursor,
  loadingMore,
  onLoadMore,
}: {
  results: ApiCallResult[];
  error: string | null;
  cursor: string | null;
  loadingMore: boolean;
  onLoadMore: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [visibleCount, setVisibleCount] = useState(20);
  const rows = readTokenTradeRows(results.map((result) => result.response));
  const latestResult = results.at(-1);

  if (results.length === 0 && !error) {
    return null;
  }

  return (
    <section className="result-panel">
      <ResultHeader
        title={t("screener.recentTrades")}
        resultPath={latestResult?.resultPath}
      />
      <div className="result-stack c--tokenResearch_content">
        {error && <ResultError message={error} />}
        {rows.length === 0 ? (
          <>
            {!error && <p className="empty-data">{t("data.empty")}</p>}
            {latestResult && <RawJsonDetails value={latestResult.response} />}
          </>
        ) : (
          <>
            <p className="field-help c--tokenResearch_note">
              {t("data.rowCount", {
                start: 1,
                end: Math.min(visibleCount, rows.length),
                count: rows.length,
              })}
            </p>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{t("screener.tradeTime")}</th>
                    <th scope="col">{t("screener.tradeSide")}</th>
                    <th scope="col">{t("screener.volumeUsd")}</th>
                    <th scope="col">{t("screener.dex")}</th>
                    <th scope="col">{t("screener.tradePool")}</th>
                    <th scope="col">{t("screener.tradeWallet")}</th>
                    <th scope="col">{t("screener.anomalous")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, visibleCount).map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.timestamp, i18n.language)}</td>
                      <td>{row.kind || "—"}</td>
                      <td>
                        {row.volumeUsd === null
                          ? "—"
                          : formatUsd(row.volumeUsd, true, i18n.language)}
                      </td>
                      <td>{row.dex || "—"}</td>
                      <td>{row.poolAddress || "—"}</td>
                      <td>{row.walletAddress || "—"}</td>
                      <td>
                        {row.anomalous === null
                          ? "—"
                          : row.anomalous
                            ? t("screener.anomalousYes")
                            : t("screener.anomalousNo")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visibleCount < rows.length && (
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setVisibleCount((count) => count + 20)}
              >
                {t("screener.showMoreTrades")}
              </button>
            )}
            {cursor && (
              <button
                className="button button-secondary"
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
              >
                {loadingMore
                  ? `${t("screener.loadingMoreTrades")}…`
                  : t("screener.loadOlderTrades")}
              </button>
            )}
            {latestResult && (
              <RawJsonDetails
                value={results.map((result) => result.response)}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function TokenHoldersResult({
  result,
  error,
}: {
  result: ApiCallResult | null;
  error: string | null;
}) {
  const { t, i18n } = useTranslation();
  const holders = result ? readTokenHolderRows(result.response) : [];
  const updatedAt = result ? readTokenHoldersUpdatedAt(result.response) : null;
  const totalShare =
    holders.length > 0 && holders.every((holder) => holder.percentage !== null)
      ? holders.reduce((total, holder) => total + (holder.percentage ?? 0), 0)
      : null;

  if (!result && !error) {
    return null;
  }

  return (
    <section className="result-panel">
      <ResultHeader
        title={t("screener.topHolders")}
        resultPath={result?.resultPath}
      />
      <p className="field-help c--tokenResearch_note">
        {t("screener.topHoldersBeta")}
      </p>
      {error ? (
        <div className="result-stack c--tokenResearch_content">
          <ResultError message={error} />
        </div>
      ) : holders.length === 0 ? (
        <div className="c--tokenResearch_content">
          <p className="empty-data">{t("data.empty")}</p>
          {result && <RawJsonDetails value={result.response} />}
        </div>
      ) : (
        <div className="result-stack c--tokenResearch_content">
          {updatedAt && (
            <p className="field-help c--tokenResearch_note">
              {t("screener.holdersUpdatedAt")}{" "}
              {formatDateTime(updatedAt, i18n.language)}
            </p>
          )}
          {totalShare !== null && (
            <p className="field-help c--tokenResearch_note">
              {t("screener.topHoldersShare", {
                share: `${new Intl.NumberFormat(i18n.language, {
                  maximumFractionDigits: 2,
                }).format(totalShare)}%`,
              })}
            </p>
          )}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{t("screener.holderRank")}</th>
                  <th scope="col">{t("screener.holderAddress")}</th>
                  <th scope="col">{t("screener.holderAmount")}</th>
                  <th scope="col">{t("screener.holderShare")}</th>
                  <th scope="col">{t("screener.holderValue")}</th>
                </tr>
              </thead>
              <tbody>
                {holders.map((holder) => (
                  <tr key={`${holder.rank}-${holder.address}`}>
                    <th scope="row">{holder.rank}</th>
                    <td>
                      {holder.label
                        ? `${holder.address} (${holder.label})`
                        : holder.address}
                    </td>
                    <td>
                      {holder.amount === null
                        ? "—"
                        : formatTokenAmount(holder.amount, i18n.language)}
                    </td>
                    <td>
                      {holder.percentage === null
                        ? "—"
                        : `${new Intl.NumberFormat(i18n.language, {
                            maximumFractionDigits: 4,
                          }).format(holder.percentage)}%`}
                    </td>
                    <td>
                      {holder.valueUsd === null
                        ? "—"
                        : formatUsd(holder.valueUsd, true, i18n.language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result && <RawJsonDetails value={result.response} />}
        </div>
      )}
    </section>
  );
}
