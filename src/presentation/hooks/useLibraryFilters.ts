import { useState } from "react";
import { deckParts, taxonomy } from "../features/library/libraryTaxonomy";
import type { StoredRecord } from "../../application/records/stored-record";
import { formatOf } from "../../domain/regulations/regulation";
import { unifiedBody } from "../features/studies/editorDocument";
const kindLabel: Record<string, string> = {
  matchup: "対面考察",
  video: "動画研究",
  reflection: "振り返り",
};

const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");
export function useLibraryFilters(
  rows: (name: string) => StoredRecord[],
  current: string,
  mine?: string,
) {
  const [query, setQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState("スタンダード"),
    [envFilter, setEnvFilter] = useState(""),
    [kindFilter, setKindFilter] = useState(""),
    [statusFilter, setStatusFilter] = useState(""),
    [fromFilter, setFromFilter] = useState(""),
    [toFilter, setToFilter] = useState(""),
    [fromVariant, setFromVariant] = useState(""),
    [toVariant, setToVariant] = useState("");

  const environmentOf = (r: StoredRecord) =>
    rows("environments").find((e) => e.id === r.environment_id);
  const matchesFormat = (r: StoredRecord) =>
    !formatFilter || formatOf(environmentOf(r)) === formatFilter;
  const environmentBadge = (r: StoredRecord) => {
    const e = environmentOf(r);
    return `${formatOf(e)} · ${str(e, "name")}${formatOf(e) === "スタンダード" && r.environment_id !== current ? " · 過去環境" : ""}`;
  };
  const visibleDocuments = rows("documents").filter((r) => {
    if ((mine ? r.owner !== mine : r.published === false) || !matchesFormat(r))
      return false;
    const m = r.metadata as Record<string, unknown>;
    const from = deckParts(m.from),
      to = deckParts(m.to);
    return (
      (!envFilter || r.environment_id === envFilter) &&
      (!kindFilter || r.kind === kindFilter) &&
      (!statusFilter || m.status === statusFilter) &&
      (!fromFilter || from.family === fromFilter) &&
      (!fromVariant || from.variant === fromVariant) &&
      (!toFilter || to.family === toFilter) &&
      (!toVariant || to.variant === toVariant) &&
      JSON.stringify([r.title, unifiedBody(r), r.plain, m])
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  });
  const deckTaxonomy = taxonomy(
    rows("documents").filter(matchesFormat),
    rows("deck_types"),
  );
  const clearFilters = () => {
    setQuery("");
    setFormatFilter("");
    setEnvFilter("");
    setKindFilter("");
    setStatusFilter("");
    setFromFilter("");
    setFromVariant("");
    setToFilter("");
    setToVariant("");
  };
  const chips = [
    ...(query ? [{ label: `検索：${query}`, clear: () => setQuery("") }] : []),
    ...(formatFilter
      ? [{ label: formatFilter, clear: () => setFormatFilter("") }]
      : []),
    ...(envFilter
      ? [
          {
            label: `環境：${str(
              rows("environments").find((e) => e.id === envFilter),
              "name",
            )}`,
            clear: () => setEnvFilter(""),
          },
        ]
      : []),
    ...(kindFilter
      ? [{ label: kindLabel[kindFilter], clear: () => setKindFilter("") }]
      : []),
    ...(statusFilter
      ? [{ label: statusFilter, clear: () => setStatusFilter("") }]
      : []),
    ...(fromFilter
      ? [
          {
            label: `使用：${fromFilter}`,
            clear: () => {
              setFromFilter("");
              setFromVariant("");
            },
          },
        ]
      : []),
    ...(fromVariant
      ? [{ label: `使用型：${fromVariant}`, clear: () => setFromVariant("") }]
      : []),
    ...(toFilter
      ? [
          {
            label: `相手：${toFilter}`,
            clear: () => {
              setToFilter("");
              setToVariant("");
            },
          },
        ]
      : []),
    ...(toVariant
      ? [{ label: `相手型：${toVariant}`, clear: () => setToVariant("") }]
      : []),
  ];

  return {
    query,
    setQuery,
    formatFilter,
    setFormatFilter,
    envFilter,
    setEnvFilter,
    kindFilter,
    setKindFilter,
    statusFilter,
    setStatusFilter,
    fromFilter,
    setFromFilter,
    toFilter,
    setToFilter,
    fromVariant,
    setFromVariant,
    toVariant,
    setToVariant,
    environmentOf,
    matchesFormat,
    environmentBadge,
    visibleDocuments,
    deckTaxonomy,
    clearFilters,
    chips,
  };
}
