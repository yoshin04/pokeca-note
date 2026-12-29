import { useEffect, useState } from "react";
import {
  decodeLibraryState,
  encodeLibraryState,
  decodePracticeFormat,
  encodePracticeFormat,
  normalizeStudyFilterURL,
} from "../features/library/libraryFilterState";
import { studyDeck } from "../features/library/libraryTaxonomy";
import type { StoredRecord } from "../../application/records/stored-record";
import { formatOf } from "../../domain/regulations/regulation";
import { unifiedBody } from "../features/studies/editorDocument";
const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");
export function useLibraryFilters(
  rows: (name: string) => StoredRecord[],
  current: string,
  mine?: string,
  studyPage = false,
) {
  const read = () =>
    decodeLibraryState(new URLSearchParams(location.search).get("library"));
  const readFormat = () => {
    const p = new URLSearchParams(location.search);
    return decodePracticeFormat(p.get("practiceFormat"), p.get("library"));
  };
  const [filters, setFilters] = useState(read),
    [formatFilter, setPracticeFormat] = useState(readFormat);
  useEffect(() => {
    const pop = () => {
      setFilters(read());
      setPracticeFormat(readFormat());
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (!studyPage) return;
    const url = normalizeStudyFilterURL(new URL(location.href));
    if (url.href !== location.href)
      history.replaceState(history.state, "", url);
  }, [studyPage, filters]);
  const push = (url: URL) => {
    history.pushState(
      {
        ...history.state,
        pokecaIndex: Number(history.state?.pokecaIndex ?? 0) + 1,
      },
      "",
      url,
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
  };
  const update = (changes: Record<string, string>) => {
    const url = normalizeStudyFilterURL(new URL(location.href));
    url.searchParams.set(
      "library",
      encodeLibraryState({ ...read(), ...changes }),
    );
    push(url);
  };
  const query = filters.query ?? "",
    setQuery = (query: string) => update({ query });
  const fromFilter = filters.from ?? "",
    setFromFilter = (from: string) => update({ from });
  const setFormatFilter = (format: string) => {
    const url = new URL(location.href);
    url.searchParams.set("practiceFormat", encodePracticeFormat(format));
    push(url);
  };
  const environmentOf = (r: StoredRecord) =>
    rows("environments").find((e) => e.id === r.environment_id);
  const matchesFormat = (r: StoredRecord) =>
    !formatFilter || formatOf(environmentOf(r)) === formatFilter;
  const environmentBadge = (r: StoredRecord) => {
    const e = environmentOf(r);
    return `${formatOf(e)} · ${str(e, "name")}${formatOf(e) === "スタンダード" && r.environment_id !== current ? " · 過去環境" : ""}`;
  };
  const libraryDocuments = [
    ...new Map(rows("documents").map((r) => [r.id, r])).values(),
  ].filter((r) => (mine ? r.owner === mine : r.published !== false));
  const visibleDocuments = libraryDocuments.filter((r) => {
    const from = studyDeck(r, "used", rows("deck_types"), rows("decks"));
    return (
      (!fromFilter || from.family === fromFilter) &&
      JSON.stringify([r.title, unifiedBody(r), r.plain, r.metadata ?? {}])
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  });
  const clearFilters = () => update({ query: "", from: "" });
  return {
    query,
    setQuery,
    fromFilter,
    setFromFilter,
    formatFilter,
    setFormatFilter,
    matchesFormat,
    environmentBadge,
    visibleDocuments,
    libraryDocuments,
    clearFilters,
  };
}
