import { useState, type FormEvent } from "react";
import { executeApi, type ApiCallResult } from "../api";
import { readNextCursor } from "../data/visualization-data";
import { useTranslation } from "../i18n";
import {
  PoolResults,
  RwaPriceChart,
  TokenHoldersResult,
  TokenOhlcvResult,
  TokenOverviewResult,
  TokenTradesResult,
} from "./DataVisualizations";
import { JsonResult } from "./JsonResult";
import { SolanaRwaComparison } from "./SolanaRwaComparison";

type WalletAnalysisProps = {
  onResult: (result: ApiCallResult) => void;
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function WalletAnalysis({ onResult }: WalletAnalysisProps) {
  const { t } = useTranslation();
  const [address, setAddress] = useState("");
  const [networks, setNetworks] = useState("eth,base");
  const [balances, setBalances] = useState<ApiCallResult | null>(null);
  const [pnl, setPnl] = useState<ApiCallResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBalances(null);
    setPnl(null);
    setLoading(true);
    try {
      const [balanceOutcome, pnlOutcome] = await Promise.allSettled([
        executeApi("onchain-wallet-balances", {
          address,
          networks: networks.trim(),
          per_page: 50,
        }),
        executeApi("onchain-wallet-pnl", {
          address,
          networks: networks.trim(),
          per_page: 30,
        }),
      ]);
      if (balanceOutcome.status === "fulfilled") {
        setBalances(balanceOutcome.value);
        onResult(balanceOutcome.value);
      }
      if (pnlOutcome.status === "fulfilled") {
        setPnl(pnlOutcome.value);
        onResult(pnlOutcome.value);
      }
      const failures = [balanceOutcome, pnlOutcome].filter(
        (outcome) => outcome.status === "rejected",
      );
      if (failures.length > 0) {
        setError(
          failures
            .map((outcome) =>
              getErrorMessage(outcome.reason, t("common.requestFailed")),
            )
            .join(" "),
        );
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError, t("common.requestFailed")));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="workflow-layout">
      <section className="form-panel workflow-form">
        <div className="panel-title">
          <div>
            <p className="eyebrow">{t("wallet.onchainWallet")}</p>
            <h2>{t("wallet.balancesAndPnl")}</h2>
          </div>
        </div>
        <p className="endpoint-description">{t("wallet.description")}</p>
        <form onSubmit={submit}>
          <label className="field">
            <span>{t("wallet.address")}</span>
            <input
              value={address}
              onChange={(event) => setAddress(event.currentTarget.value)}
              placeholder={t("wallet.addressPlaceholder")}
              required
            />
          </label>
          <label className="field">
            <span>{t("wallet.networks")}</span>
            <input
              value={networks}
              onChange={(event) => setNetworks(event.currentTarget.value)}
              placeholder={t("wallet.networksPlaceholder")}
              required
            />
          </label>
          <p className="field-help">{t("wallet.savedResults")}</p>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <button
            className="button button-primary"
            type="submit"
            disabled={loading}
          >
            {loading ? `${t("wallet.analyzing")}…` : t("wallet.analyze")}
          </button>
        </form>
      </section>
      <div className="result-stack">
        <JsonResult result={balances} title={t("wallet.tokenBalances")} />
        <JsonResult result={pnl} title={t("wallet.profitAndLoss")} />
      </div>
    </div>
  );
}

type RwaAnalyticsProps = {
  onResult: (result: ApiCallResult) => void;
};

export function RwaAnalytics({ onResult }: RwaAnalyticsProps) {
  const { t } = useTranslation();
  const [id, setId] = useState("gold");
  const [markets, setMarkets] = useState<ApiCallResult | null>(null);
  const [chart, setChart] = useState<ApiCallResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadMarkets() {
    setError("");
    setLoading(true);
    try {
      const result = await executeApi("rwas-markets", {
        order: "market_cap_desc",
        per_page: 20,
        page: 1,
        price_change_percentage: "24h,7d",
      });
      setMarkets(result);
      onResult(result);
    } catch (requestError) {
      setError(getErrorMessage(requestError, t("common.requestFailed")));
    } finally {
      setLoading(false);
    }
  }

  async function loadChart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await executeApi("rwa-market-chart", {
        id: id.trim(),
        days: 30,
      });
      setChart(result);
      onResult(result);
    } catch (requestError) {
      setError(getErrorMessage(requestError, t("common.requestFailed")));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="recipe-page">
      <SolanaRwaComparison />
      <section className="form-panel">
        <div className="panel-title">
          <div>
            <p className="eyebrow">{t("rwa.realWorldAssets")}</p>
            <h2>{t("rwa.marketData")}</h2>
          </div>
          <button
            className="button button-primary"
            type="button"
            onClick={loadMarkets}
            disabled={loading}
          >
            {loading ? `${t("common.loading")}…` : t("rwa.loadMarkets")}
          </button>
        </div>
        <p className="endpoint-description">{t("rwa.description")}</p>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        <form className="inline-form" onSubmit={loadChart}>
          <label className="field">
            <span>{t("rwa.id")}</span>
            <input
              value={id}
              onChange={(event) => setId(event.currentTarget.value)}
              required
            />
          </label>
          <button
            className="button button-secondary"
            type="submit"
            disabled={loading}
          >
            {t("rwa.loadChart")}
          </button>
        </form>
      </section>
      <JsonResult result={markets} title={t("rwa.markets")} />
      <RwaPriceChart result={chart} />
    </div>
  );
}

type TradingScreenerProps = {
  onResult: (result: ApiCallResult) => void;
};

type TokenResearchErrors = {
  overview: string;
  ohlcv: string;
  trades: string;
  holders: string;
};

type TokenResearchResults = {
  overview: ApiCallResult | null;
  ohlcv: ApiCallResult | null;
  holders: ApiCallResult | null;
};

type TradeQuery = {
  network: string;
  token_address: string;
  from: string;
  to: string;
};

export function TradingScreener({ onResult }: TradingScreenerProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"pools" | "token">("pools");
  const [network, setNetwork] = useState("");
  const [result, setResult] = useState<ApiCallResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tokenNetwork, setTokenNetwork] = useState("");
  const [tokenAddress, setTokenAddress] = useState("");
  const [tokenFormError, setTokenFormError] = useState("");
  const [tradePeriod, setTradePeriod] = useState<"7" | "30">("7");
  const [tokenResults, setTokenResults] = useState<TokenResearchResults>({
    overview: null,
    ohlcv: null,
    holders: null,
  });
  const [tokenErrors, setTokenErrors] = useState<TokenResearchErrors>({
    overview: "",
    ohlcv: "",
    trades: "",
    holders: "",
  });
  const [tradePages, setTradePages] = useState<ApiCallResult[]>([]);
  const [tradeCursor, setTradeCursor] = useState<string | null>(null);
  const [tradeQuery, setTradeQuery] = useState<TradeQuery | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [loadingMoreTrades, setLoadingMoreTrades] = useState(false);
  const [researchId, setResearchId] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const params: Record<string, unknown> = {
        sort: "h24_volume_usd_desc",
        include: "base_token,quote_token,dex,network",
        page: 1,
      };
      if (network.trim()) {
        params.networks = network.trim();
      }
      const response = await executeApi("onchain-pools-megafilter", params);
      setResult(response);
      onResult(response);
    } catch (requestError) {
      setError(getErrorMessage(requestError, t("common.requestFailed")));
    } finally {
      setLoading(false);
    }
  }

  async function showRwaQuotePools() {
    setError("");
    setLoading(true);
    try {
      const response = await executeApi("onchain-pools-megafilter", {
        quote_token_preset: "rwa_stock",
        sort: "h24_volume_usd_desc",
        include: "base_token,quote_token,dex,network",
        page: 1,
      });
      setResult(response);
      onResult(response);
    } catch (requestError) {
      setError(getErrorMessage(requestError, t("common.requestFailed")));
    } finally {
      setLoading(false);
    }
  }

  async function submitTokenResearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestedNetwork = tokenNetwork.trim();
    const requestedAddress = tokenAddress.trim();
    if (!requestedNetwork || !requestedAddress) {
      setTokenFormError(t("screener.tokenInputRequired"));
      return;
    }
    setTokenFormError("");
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(
      Date.now() - Number(tradePeriod) * 24 * 60 * 60 * 1000,
    )
      .toISOString()
      .slice(0, 10);
    const nextTradeQuery = {
      network: requestedNetwork,
      token_address: requestedAddress,
      from: startDate,
      to: endDate,
    };

    setResearchId((id) => id + 1);
    setTokenResults({ overview: null, ohlcv: null, holders: null });
    setTokenErrors({ overview: "", ohlcv: "", trades: "", holders: "" });
    setTradePages([]);
    setTradeCursor(null);
    setTradeQuery(nextTradeQuery);
    setTokenLoading(true);

    try {
      const outcomes = await Promise.allSettled([
        executeApi("onchain-token", {
          network: requestedNetwork,
          address: requestedAddress,
          include: "top_pools",
        }),
        executeApi("onchain-token-ohlcv", {
          network: requestedNetwork,
          token_address: requestedAddress,
          timeframe: "day",
          limit: 30,
          currency: "usd",
        }),
        executeApi("onchain-token-trades-range", {
          ...nextTradeQuery,
          per_page: 100,
        }),
        executeApi("onchain-token-top-holders", {
          network: requestedNetwork,
          address: requestedAddress,
          holders: 10,
        }),
      ]);
      const [overview, ohlcv, trades, holders] = outcomes;
      const overviewResult =
        overview.status === "fulfilled" ? overview.value : null;
      const ohlcvResult = ohlcv.status === "fulfilled" ? ohlcv.value : null;
      const tradesResult = trades.status === "fulfilled" ? trades.value : null;
      const holdersResult =
        holders.status === "fulfilled" ? holders.value : null;

      setTokenResults({
        overview: overviewResult,
        ohlcv: ohlcvResult,
        holders: holdersResult,
      });
      setTokenErrors({
        overview:
          overview.status === "rejected"
            ? getErrorMessage(overview.reason, t("common.requestFailed"))
            : "",
        ohlcv:
          ohlcv.status === "rejected"
            ? getErrorMessage(ohlcv.reason, t("common.requestFailed"))
            : "",
        trades:
          trades.status === "rejected"
            ? getErrorMessage(trades.reason, t("common.requestFailed"))
            : "",
        holders:
          holders.status === "rejected"
            ? getErrorMessage(holders.reason, t("common.requestFailed"))
            : "",
      });
      setTradePages(tradesResult ? [tradesResult] : []);
      setTradeCursor(
        tradesResult ? readNextCursor(tradesResult.response) : null,
      );
      for (const outcome of outcomes) {
        if (outcome.status === "fulfilled") {
          onResult(outcome.value);
        }
      }
    } finally {
      setTokenLoading(false);
    }
  }

  async function loadOlderTrades() {
    if (!tradeCursor || !tradeQuery || loadingMoreTrades) {
      return;
    }
    setLoadingMoreTrades(true);
    setTokenErrors((current) => ({ ...current, trades: "" }));
    try {
      const response = await executeApi("onchain-token-trades-range", {
        ...tradeQuery,
        cursor: tradeCursor,
        per_page: 100,
      });
      setTradePages((pages) => [...pages, response]);
      setTradeCursor(readNextCursor(response.response));
      onResult(response);
    } catch (requestError) {
      setTokenErrors((current) => ({
        ...current,
        trades: getErrorMessage(requestError, t("common.requestFailed")),
      }));
    } finally {
      setLoadingMoreTrades(false);
    }
  }

  return (
    <div className="recipe-page">
      <section className="form-panel">
        <div className="panel-title">
          <div>
            <p className="eyebrow">GeckoTerminal</p>
            <h2>
              {mode === "pools"
                ? t("screener.poolScreener")
                : t("screener.tokenResearch")}
            </h2>
          </div>
        </div>
        <div
          className="inline-form"
          role="group"
          aria-label={t("screener.mode")}
        >
          <button
            className={`button ${mode === "pools" ? "button-primary" : "button-secondary"}`}
            type="button"
            aria-pressed={mode === "pools"}
            onClick={() => setMode("pools")}
          >
            {t("screener.poolMode")}
          </button>
          <button
            className={`button ${mode === "token" ? "button-primary" : "button-secondary"}`}
            type="button"
            aria-pressed={mode === "token"}
            onClick={() => setMode("token")}
          >
            {t("screener.tokenMode")}
          </button>
        </div>
        {mode === "pools" ? (
          <>
            <p className="endpoint-description">{t("screener.description")}</p>
            <form className="inline-form" onSubmit={submit}>
              <label className="field">
                <span>{t("screener.networksOptional")}</span>
                <input
                  value={network}
                  onChange={(event) => setNetwork(event.currentTarget.value)}
                  placeholder="eth,base"
                />
              </label>
              <button
                className="button button-primary"
                type="submit"
                disabled={loading}
              >
                {loading
                  ? `${t("screener.screening")}…`
                  : t("screener.findPools")}
              </button>
              <button
                className="button button-secondary"
                type="button"
                onClick={showRwaQuotePools}
                disabled={loading}
              >
                {t("screener.rwaQuotePools")}
              </button>
            </form>
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
          </>
        ) : (
          <>
            <p className="endpoint-description">
              {t("screener.tokenDescription")}
            </p>
            <form className="inline-form" onSubmit={submitTokenResearch}>
              <label className="field">
                <span>{t("screener.network")}</span>
                <input
                  required
                  value={tokenNetwork}
                  onChange={(event) => {
                    setTokenNetwork(event.currentTarget.value);
                    setTokenFormError("");
                  }}
                  placeholder={t("screener.networkPlaceholder")}
                />
              </label>
              <label className="field">
                <span>{t("screener.tokenAddress")}</span>
                <input
                  required
                  value={tokenAddress}
                  onChange={(event) => {
                    setTokenAddress(event.currentTarget.value);
                    setTokenFormError("");
                  }}
                  placeholder={t("screener.tokenAddressPlaceholder")}
                />
              </label>
              <label className="field">
                <span>{t("screener.tradePeriod")}</span>
                <select
                  value={tradePeriod}
                  onChange={(event) =>
                    setTradePeriod(
                      event.currentTarget.value === "30" ? "30" : "7",
                    )
                  }
                >
                  <option value="7">{t("screener.last7Days")}</option>
                  <option value="30">{t("screener.last30Days")}</option>
                </select>
              </label>
              <button
                className="button button-primary"
                type="submit"
                disabled={tokenLoading || loadingMoreTrades}
              >
                {tokenLoading
                  ? `${t("screener.researching")}…`
                  : loadingMoreTrades
                    ? `${t("screener.loadingMoreTrades")}…`
                    : t("screener.searchToken")}
              </button>
            </form>
            {tokenFormError && (
              <p className="error-message" role="alert">
                {tokenFormError}
              </p>
            )}
            {tokenLoading && (
              <p className="endpoint-description" role="status">
                {t("screener.researching")}…
              </p>
            )}
          </>
        )}
      </section>
      {mode === "pools" ? (
        <PoolResults result={result} />
      ) : (
        <>
          <TokenOverviewResult
            result={tokenResults.overview}
            error={tokenErrors.overview || null}
          />
          <TokenOhlcvResult
            result={tokenResults.ohlcv}
            error={tokenErrors.ohlcv || null}
          />
          <TokenTradesResult
            key={researchId}
            results={tradePages}
            error={tokenErrors.trades || null}
            cursor={tradeCursor}
            loadingMore={loadingMoreTrades}
            onLoadMore={loadOlderTrades}
          />
          <TokenHoldersResult
            result={tokenResults.holders}
            error={tokenErrors.holders || null}
          />
        </>
      )}
    </div>
  );
}
