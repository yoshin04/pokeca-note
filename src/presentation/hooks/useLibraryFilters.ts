import { useEffect, useState } from "react";
import {
  decodeLibraryState,
  encodeLibraryState,
} from "../features/library/libraryFilterState";
import {
  studyDeck,
  taxonomy,
  UNCLASSIFIED,
  ALL_FAMILIES,
} from "../features/library/libraryTaxonomy";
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
  const read = () =>
    decodeLibraryState(new URLSearchParams(location.search).get("library"));
  const [filters, setFilters] = useState(read);
  useEffect(() => {
    const pop = () => setFilters(read());
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const update = (changes: Record<string, string>) => {
    const next = { ...read(), ...changes };
    const url = new URL(location.href);
    url.searchParams.set("library", encodeLibraryState(next));
    history.pushState(
      {
        ...history.state,
        pokecaIndex: Number(history.state?.pokecaIndex ?? 0) + 1,
      },
      "",
      url,
    );
    setFilters(next);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };
  const query = filters.query ?? "",
    setQuery = (query: string) => update({ query });
  const formatFilter = filters.format ?? "",
    setFormatFilter = (format: string) => update({ format });
  const envFilter = filters.env ?? "",
    setEnvFilter = (env: string) => update({ env });
  const kindFilter = filters.kind ?? "",
    setKindFilter = (kind: string) => update({ kind });
  const statusFilter = filters.status ?? "",
    setStatusFilter = (status: string) => update({ status });
  const fromFilter = filters.from ?? "",
    setFromFilter = (from: string) => update({ from, fromVariant: "" });
  const toFilter = filters.to ?? "",
    setToFilter = (to: string) => update({ to, toVariant: "" });
  const fromVariant = filters.fromVariant ?? "",
    setFromVariant = (fromVariant: string) => update({ fromVariant });
  const toVariant = filters.toVariant ?? "",
    setToVariant = (toVariant: string) => update({ toVariant });

  const environmentOf = (r: StoredRecord) =>
    rows("environments").find((e) => e.id === r.environment_id);
  const matchesFormat = (r: StoredRecord) =>
    !formatFilter || formatOf(environmentOf(r)) === formatFilter;
  const environmentBadge = (r: StoredRecord) => {
    const e = environmentOf(r);
    return `${formatOf(e)} · ${str(e, "name")}${formatOf(e) === "スタンダード" && r.environment_id !== current ? " · 過去環境" : ""}`;
  };
  const visibleDocuments = [
    ...new Map(rows("documents").map((r) => [r.id, r])).values(),
  ].filter((r) => {
    if ((mine ? r.owner !== mine : r.published === false) || !matchesFormat(r))
      return false;
    const m = (r.metadata ?? {}) as Record<string, unknown>;
    const from = studyDeck(r, "used", rows("deck_types"), rows("decks")),
      to = studyDeck(r, "opponent", rows("deck_types"), rows("decks"));
    return (
      (!envFilter || r.environment_id === envFilter) &&
      (!kindFilter || r.kind === kindFilter) &&
      (!statusFilter || m.status === statusFilter) &&
      (!fromFilter ||
        fromFilter === ALL_FAMILIES ||
        from.family === fromFilter) &&
      (!fromVariant || from.variant === fromVariant) &&
      (!toFilter || to.family === toFilter) &&
      (!toVariant || to.variant === toVariant) &&
      JSON.stringify([r.title, unifiedBody(r), r.plain, m])
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  });
  const libraryDocuments = rows("documents").filter(
    (r) =>
      (mine ? r.owner === mine : r.published !== false) && matchesFormat(r),
  );
  const deckTaxonomy = taxonomy(
    libraryDocuments,
    rows("deck_types"),
    rows("decks"),
    ["opponent"],
  );
  const clearFilters = () =>
    update({
      query: "",
      format: "",
      env: "",
      kind: "",
      status: "",
      from: "",
      fromVariant: "",
      to: "",
      toVariant: "",
    });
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
            label: `使用：${fromFilter === UNCLASSIFIED ? "未分類・未設定" : fromFilter === ALL_FAMILIES ? "すべて" : fromFilter}`,
            clear: () => {
              setFromFilter("");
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
            label: `相手：${toFilter === UNCLASSIFIED ? "未分類・未設定" : toFilter}`,
            clear: () => {
              setToFilter("");
            },
          },
        ]
      : []),
    ...(toVariant
      ? [{ label: `相手型：${toVariant}`, clear: () => setToVariant("") }]
      : []),
  ];

  return {
    libraryDocuments,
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
