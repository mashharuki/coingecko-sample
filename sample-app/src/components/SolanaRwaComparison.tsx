import { type FormEvent, useState } from "react";
import { compareSolanaRwa } from "../../../sample/src/utils/solana-rwa";
import { executeApi } from "../api";
import { useTranslation } from "../i18n";

type Comparison = Awaited<ReturnType<typeof compareSolanaRwa>>;

export function SolanaRwaComparison() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const [id, setId] = useState("apple");
  const [result, setResult] = useState<Comparison | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const currency = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
  const usd = (value: number | null) =>
    value === null ? "—" : currency.format(value);
  const date = (value: string | null) => {
    const timestamp = value === null ? Number.NaN : Date.parse(value);
    return Number.isFinite(timestamp) ? dateTime.format(timestamp) : "—";
  };

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    setLoading(true);
    setError("");
    try {
      setResult(await compareSolanaRwa(id, executeApi));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t("common.requestFailed"),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="form-panel"
      aria-labelledby="solana-rwa-heading"
      aria-busy={loading}
    >
      <div className="panel-title">
        <h2 id="solana-rwa-heading">{t("rwa.solanaComparison")}</h2>
      </div>
      <p className="endpoint-description">{t("rwa.solanaDescription")}</p>
      <form className="inline-form" onSubmit={load}>
        <label className="field">
          <span>{t("rwa.id")}</span>
          <input
            list="solana-rwa-examples"
            value={id}
            onChange={(event) => setId(event.currentTarget.value)}
            required
          />
          <datalist id="solana-rwa-examples">
            <option value="apple" />
            <option value="nvidia" />
            <option value="tesla" />
            <option value="gold" />
          </datalist>
        </label>
        <button
          className="button button-primary"
          type="submit"
          disabled={loading || !id.trim()}
        >
          {loading ? t("common.loading") : t("rwa.comparePools")}
        </button>
      </form>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="result-stack">
          <h3>{result.name}</h3>
          <p className="endpoint-description">
            {t("rwa.snapshotTime", { date: date(result.capturedAt) })}
            <br />
            {t("rwa.aggregatePrice", {
              price: usd(result.aggregateTokenizedPriceUsd),
              date: date(result.aggregateUpdatedAt),
            })}
          </p>
          <p className="endpoint-description">
            <code>{result.resultPath}</code>
          </p>
          {result.availableTokenCount === 0 && <p>{t("rwa.noSolanaTokens")}</p>}
          {result.availableTokenCount > result.tokens.length && (
            <p>
              {t("rwa.tokenLimit", {
                shown: result.tokens.length,
                total: result.availableTokenCount,
              })}
            </p>
          )}
          {result.tokens.map((token) => (
            <section className="form-panel" key={token.mint}>
              <div className="panel-title">
                <div>
                  <h4>
                    {token.name}
                    {token.symbol && ` (${token.symbol.toUpperCase()})`}
                  </h4>
                  <p className="endpoint-description">
                    {t("rwa.issuer", { name: token.issuer ?? "—" })}
                  </p>
                  <a
                    href={`https://explorer.solana.com/address/${token.mint}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <code>{token.mint}</code>
                  </a>
                </div>
              </div>
              {token.status === "error" ? (
                <p className="error-message" role="alert">
                  {token.message}
                </p>
              ) : (
                <>
                  <p className="endpoint-description">
                    {token.spreadPct !== null
                      ? t("rwa.poolSpread", {
                          gap: decimal.format(token.spreadPct),
                          count: token.pricedPoolCount,
                        })
                      : t(
                          token.pools.length === 0
                            ? "rwa.noPools"
                            : "rwa.insufficientPools",
                        )}
                  </p>
                  {token.pools.length > 0 && (
                    <div
                      className="table-scroll"
                      tabIndex={0}
                      role="region"
                      aria-label={token.name}
                    >
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">{t("rwa.pool")}</th>
                            <th scope="col">{t("rwa.poolPrice")}</th>
                            <th scope="col">{t("rwa.poolReserve")}</th>
                            <th scope="col">{t("rwa.poolVolume")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {token.pools.map((pool) => (
                            <tr key={pool.address}>
                              <th scope="row">
                                <a
                                  href={`https://www.geckoterminal.com/solana/pools/${encodeURIComponent(pool.address)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {pool.name}
                                </a>
                              </th>
                              <td>{usd(pool.priceUsd)}</td>
                              <td>{usd(pool.reserveUsd)}</td>
                              <td>{usd(pool.volume24hUsd)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="endpoint-description">
                    <code>{token.resultPath}</code>
                  </p>
                </>
              )}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
