import { Flex, Heading, Stack } from "lism-css/react";
import { FileJson2 } from "lucide-react";
import { useState } from "react";
import type { ApiCallResult } from "../api";
import {
  flattenRecord,
  formatResponseValue,
  getResponseColumns,
  isNumericRows,
  isRecord,
  isScalar,
  numericRowsToRecords,
} from "../data/response-view";
import { useTranslation } from "../i18n";

type JsonResultProps = {
  result: ApiCallResult | null;
  title?: string;
};

type ResponseNodeProps = {
  value: unknown;
  label?: string;
  path: string;
};

const pageSize = 20;
const hiddenPathSegments = new Set(["attributes", "data", "relationships"]);

function humanizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function labelForPath(path: string, t: ReturnType<typeof useTranslation>["t"]) {
  return path
    .split(".")
    .filter((segment) => !hiddenPathSegments.has(segment))
    .map((segment) =>
      t(`data.fields.${segment}`, { defaultValue: humanizeKey(segment) }),
    )
    .join(" / ");
}

function isNumericString(value: unknown): boolean {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    /^-?\d+(?:\.\d+)?$/.test(value.trim())
  );
}

function ResponseTable({
  records,
  label,
}: {
  records: Record<string, unknown>[];
  label?: string;
}) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(0);
  const columns = getResponseColumns(records).slice(0, 7);
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const firstIndex = currentPage * pageSize;
  const visibleRecords = records.slice(firstIndex, firstIndex + pageSize);
  const seenRowKeys = new Map<string, number>();

  return (
    <Stack g="10">
      {label && (
        <Heading level="3" fz="s">
          {label}
        </Heading>
      )}
      <div className="table-scroll">
        <table className="c--responseTable">
          <caption className="visually-hidden">
            {label ?? t("common.response")}
          </caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th scope="col" key={column}>
                  {labelForPath(column, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRecords.map((record) => {
              const flatRecord = flattenRecord(record);
              const identity = String(
                record.id ?? flatRecord.timestamp ?? JSON.stringify(flatRecord),
              );
              const duplicateIndex = seenRowKeys.get(identity) ?? 0;
              seenRowKeys.set(identity, duplicateIndex + 1);
              return (
                <tr key={`${identity}-${duplicateIndex}`}>
                  {columns.map((column) => {
                    const value = flatRecord[column];
                    const formatted = formatResponseValue(
                      value,
                      column,
                      i18n.language,
                    );
                    const isNumeric =
                      typeof value === "number" || isNumericString(value);
                    return (
                      <td
                        key={column}
                        data-numeric={isNumeric ? "true" : undefined}
                        title={formatted.length > 80 ? formatted : undefined}
                      >
                        {formatted.length > 80
                          ? `${formatted.slice(0, 77)}…`
                          : formatted}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {records.length > pageSize && (
        <Flex className="c--responsePagination" ai="center" jc="between" g="10">
          <span aria-live="polite">
            {t("data.rowCount", {
              start: firstIndex + 1,
              end: Math.min(firstIndex + pageSize, records.length),
              count: records.length,
            })}
          </span>
          <Flex g="5">
            <button
              className="button button-secondary"
              type="button"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              {t("data.previous")}
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={currentPage >= pageCount - 1}
              onClick={() => setPage(currentPage + 1)}
            >
              {t("data.next")}
            </button>
          </Flex>
        </Flex>
      )}
    </Stack>
  );
}

function KeyValueTable({
  entries,
  label,
}: {
  entries: [string, unknown][];
  label?: string;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Stack g="10">
      {label && (
        <Heading level="3" fz="s">
          {label}
        </Heading>
      )}
      <div className="table-scroll">
        <table className="c--responseTable">
          <caption className="visually-hidden">
            {label ?? t("common.response")}
          </caption>
          <tbody>
            {entries.map(([key, value]) => (
              <tr key={key}>
                <th scope="row">{labelForPath(key, t)}</th>
                <td
                  data-numeric={
                    typeof value === "number" || isNumericString(value)
                      ? "true"
                      : undefined
                  }
                >
                  {formatResponseValue(value, key, i18n.language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}

function ResponseNode({ value, label, path }: ResponseNodeProps) {
  const { t } = useTranslation();

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <p className="empty-data">{t("data.empty")}</p>;
    }
    if (value.every(isRecord) && getResponseColumns(value).length > 0) {
      return <ResponseTable records={value} label={label} />;
    }
    if (isNumericRows(value)) {
      return (
        <ResponseTable
          records={numericRowsToRecords(value, path)}
          label={label}
        />
      );
    }
    if (value.every(isScalar)) {
      return (
        <ResponseTable
          records={value.map((item) => ({ value: item }))}
          label={label}
        />
      );
    }
    const seenKeys = new Map<string, number>();
    const children = value.map((item, index) => {
      const identity = JSON.stringify(item) ?? String(item);
      const duplicateIndex = seenKeys.get(identity) ?? 0;
      seenKeys.set(identity, duplicateIndex + 1);
      return { item, index, key: `${path}-${identity}-${duplicateIndex}` };
    });
    return (
      <Stack g="20">
        {children.map(({ item, index, key }) => (
          <ResponseNode
            key={key}
            value={item}
            label={`${label ?? t("common.response")} ${index + 1}`}
            path={`${path}.${index}`}
          />
        ))}
      </Stack>
    );
  }

  if (isRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return <p className="empty-data">{t("data.empty")}</p>;
    }

    const scalarEntries = entries.filter(([, item]) => isScalar(item));
    const nestedEntries = entries.filter(([, item]) => !isScalar(item));
    return (
      <Stack g="20">
        {scalarEntries.length > 0 && (
          <KeyValueTable entries={scalarEntries} label={label} />
        )}
        {nestedEntries.map(([key, item]) => (
          <ResponseNode
            key={`${path}.${key}`}
            value={item}
            label={labelForPath(key, t)}
            path={path ? `${path}.${key}` : key}
          />
        ))}
      </Stack>
    );
  }

  return (
    <KeyValueTable
      entries={[[label ?? t("data.value"), value]]}
      label={undefined}
    />
  );
}

export function RawJsonDetails({ value }: { value: unknown }) {
  const { t } = useTranslation();
  return (
    <details className="c--rawResponse">
      <summary>{t("data.showRaw")}</summary>
      <pre className="json-result">
        <code>{JSON.stringify(value, null, 2) ?? String(value)}</code>
      </pre>
    </details>
  );
}

function StructuredResponse({ value }: { value: unknown }) {
  return (
    <Stack g="20" p="20">
      <ResponseNode value={value} path="" />
      <RawJsonDetails value={value} />
    </Stack>
  );
}

export function JsonResult({ result, title }: JsonResultProps) {
  const { t } = useTranslation();
  if (!result) {
    return null;
  }

  return (
    <section className="result-panel" aria-live="polite">
      <div className="result-header">
        <h2>{title ?? t("common.response")}</h2>
        <span className="result-file">
          <FileJson2 size={16} aria-hidden="true" />
          {result.resultPath}
        </span>
      </div>
      <StructuredResponse key={result.resultPath} value={result.response} />
    </section>
  );
}

export function JsonValue({
  value,
  title,
  resultPath,
}: {
  value: unknown;
  title: string;
  resultPath?: string;
}) {
  return (
    <section className="result-panel" aria-live="polite">
      <div className="result-header">
        <h2>{title}</h2>
        {resultPath && <span className="result-file">{resultPath}</span>}
      </div>
      <StructuredResponse value={value} />
    </section>
  );
}
