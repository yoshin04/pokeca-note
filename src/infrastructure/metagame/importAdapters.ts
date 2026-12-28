import { normalize, type Observation } from "../../domain/metagame/metagame";
/** Provider fetchers are intentionally disabled until collection/reuse conditions are confirmed. */
export const providers = [
  {
    name: "ポケカブック",
    url: "https://pokecabook.com/privacy-policy",
    automatic: false,
  },
  { name: "ポケカ飯", url: "https://pokekameshi.com/", automatic: false },
] as const;
export interface ImportAdapter {
  parse(input: string): ReturnType<typeof normalize>;
}
export function csvCells(input: string): string[][] {
  const rows: string[][] = [],
    row: string[] = [];
  let cell = "",
    quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (!quoted && cell) throw Error("CSVの引用符が不正です");
      else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some(Boolean)) rows.push([...row]);
      row.length = 0;
      cell = "";
    } else cell += c;
  }
  if (quoted) throw Error("CSVの引用符が閉じていません");
  row.push(cell);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
const columns = [
  "record_kind",
  "event_id",
  "event_date",
  "event_title",
  "format",
  "regulation",
  "coverage",
  "result_key",
  "rank",
  "official_deck_id",
  "family",
  "variant",
  "raw_classification",
  "source_url",
  "cards",
];
export const csvAdapter: ImportAdapter = {
  parse(input) {
    if (input.length > 2_000_000) throw Error("入力は2MB以内にしてください");
    const [header, ...rows] = csvCells(input.replace(/^\uFEFF/, ""));
    if (
      !header ||
      columns.some((k) => !header.includes(k)) ||
      new Set(header).size !== header.length
    )
      throw Error("CSVの必須列が不足または重複しています");
    return normalize(
      rows.map((cells) => {
        if (cells.length !== header.length)
          throw Error("CSVの列数が一致しません");
        const r = Object.fromEntries(header.map((k, i) => [k, cells[i]]));
        return {
          recordKind: r.record_kind,
          eventId: r.event_id,
          date: r.event_date,
          title: r.event_title,
          format: r.format,
          regulation: r.regulation,
          coverage: r.coverage,
          key: r.result_key,
          rank: Number(r.rank),
          deckId: r.official_deck_id,
          family: r.family,
          variant: r.variant,
          rawClassification: r.raw_classification,
          url: r.source_url,
          cards: r.cards ? JSON.parse(r.cards) : null,
        } as Observation;
      }),
    );
  },
};
export const csvTemplate = columns.join(",") + "\n";
