import { useMemo, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { apiEndpoints, executeApi, type ApiCallResult } from "../api";
import { useTranslation } from "../i18n";
import { JsonResult } from "./JsonResult";

type ApiExplorerProps = {
  onResult: (result: ApiCallResult) => void;
};

function getPathParams(path: string): string[] {
  return Array.from(path.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function ApiExplorer({ onResult }: ApiExplorerProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(apiEndpoints[0].id);
  const [pathParams, setPathParams] = useState<Record<string, string>>({});
  const [queryText, setQueryText] = useState("{}");
  const [result, setResult] = useState<ApiCallResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const endpoint =
    apiEndpoints.find((item) => item.id === selectedId) ?? apiEndpoints[0];
  const filteredEndpoints = useMemo(() => {
    const term = search.trim().toLowerCase();
    return apiEndpoints.filter(
      (item) =>
        !term ||
        item.id.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term),
    );
  }, [search]);

  const pathKeys = getPathParams(endpoint.path);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      let query: unknown;
      try {
        query = JSON.parse(queryText);
      } catch {
        throw new Error(t("explorer.invalidJson"));
      }
      if (!isRecord(query)) {
        throw new Error(t("explorer.queryMustBeObject"));
      }
      const params = { ...query, ...pathParams };
      const response = await executeApi(endpoint.id, params);
      setResult(response);
      onResult(response);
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

  function chooseEndpoint(id: string) {
    setSelectedId(id);
    setPathParams({});
    setResult(null);
    setError("");
  }

  return (
    <div className="explorer-layout">
      <section className="endpoint-browser">
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder={t("explorer.searchEndpoints")}
            aria-label={t("explorer.searchEndpoints")}
          />
        </label>
        <p className="endpoint-count">
          {t("explorer.endpointCount", { count: filteredEndpoints.length })}
        </p>
        <div className="endpoint-list">
          {filteredEndpoints.map((item) => (
            <button
              className={`endpoint-item${item.id === selectedId ? " is-selected" : ""}`}
              key={item.id}
              onClick={() => chooseEndpoint(item.id)}
              type="button"
            >
              <span>{item.id}</span>
              <small>{item.description}</small>
            </button>
          ))}
          {filteredEndpoints.length === 0 && (
            <p className="muted-text">{t("explorer.noMatchingEndpoints")}</p>
          )}
        </div>
      </section>

      <div className="explorer-main">
        <section className="form-panel">
          <div className="panel-title">
            <div>
              <p className="eyebrow">
                {t(`category.${endpoint.category}`, {
                  defaultValue: endpoint.category,
                })}
              </p>
              <h2>{endpoint.id}</h2>
            </div>
            <a href={endpoint.docsUrl} target="_blank" rel="noreferrer">
              {t("explorer.apiReference")}
            </a>
          </div>
          <p className="plan-note">
            {t("explorer.access")}:
            <strong>
              {t(`plan.${endpoint.availability}`, {
                defaultValue: endpoint.availability,
              })}
            </strong>
          </p>
          <p className="endpoint-description">{endpoint.description}</p>
          <p className="endpoint-path">
            <span>GET</span> {endpoint.path}
          </p>
          <form onSubmit={submit}>
            {pathKeys.map((key) => (
              <label className="field" key={key}>
                <span>{key}</span>
                <input
                  required
                  value={pathParams[key] ?? ""}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setPathParams((current) => ({ ...current, [key]: value }));
                  }}
                  placeholder={key}
                />
              </label>
            ))}
            <label className="field">
              <span>{t("explorer.queryParameters")}</span>
              <textarea
                rows={5}
                value={queryText}
                onChange={(event) => setQueryText(event.currentTarget.value)}
                spellCheck={false}
                aria-label={t("explorer.queryParameters")}
              />
            </label>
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
              {loading
                ? `${t("explorer.requesting")}…`
                : t("explorer.runEndpoint")}
            </button>
          </form>
        </section>
        <JsonResult result={result} />
      </div>
    </div>
  );
}
