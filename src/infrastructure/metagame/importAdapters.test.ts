import { it, expect } from "vitest";
import { csvAdapter, csvCells, csvTemplate, providers } from "./importAdapters";
const header = csvTemplate.trim().split("\n")[0];
const line = [
  "result",
  "1170207",
  "2026-12-27",
  "架空の大会",
  "スタンダード",
  "H以降",
  "上位16",
  "top16-01",
  "1",
  "fictional-a",
  "架空系統",
  "基本型",
  "元の分類",
  "https://example.invalid/event",
  "",
];
const csv = (rows: string[][]) =>
  header +
  "\r\n" +
  rows
    .map((r) => r.map((c) => '"' + c.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
it("parses quoted comma, escaped JSON and BOM without running HTML", () => {
  const data = [...line];
  data[3] = "架空,大会";
  data[12] = "<b>raw</b>";
  data[14] = JSON.stringify([{ cardId: "a", name: '架空"カード', count: 60 }]);
  const r = csvAdapter.parse("\uFEFF" + csv([data]));
  expect(r.events[0].title).toBe("架空,大会");
  expect(r.events[0].results[0].sources[0].rawClassification).toBe(
    "<b>raw</b>",
  );
  expect(r.events[0].results[0].cards![0].count).toBe(60);
});
it("deduplicates cross-source CSV and excludes introductions", () => {
  const other = [...line];
  other[13] = "https://pokekameshi.com/fictional";
  const article = [...line];
  article[0] = "article";
  expect(csvAdapter.parse(csv([line, other, article]))).toMatchObject({
    excluded: 1,
  });
  expect(
    csvAdapter.parse(csv([line, other])).events[0].results[0].sources,
  ).toHaveLength(2);
});
it("rejects malformed CSV, missing columns and malformed cards instead of partial import", () => {
  expect(() => csvCells('"unclosed')).toThrow();
  expect(() => csvAdapter.parse("x,y\na,b")).toThrow();
  const data = [...line];
  data[14] = "not json";
  expect(() => csvAdapter.parse(csv([line, data]))).toThrow();
});
it("never enables scheduled source fetching from robots or personal-use assumptions", () =>
  expect(providers.every((p) => p.automatic === false)).toBe(true));

it("rejects characters after closed quotes before rank/event values can change", () => {
  for (const suffix of ["0", "x", " ", ";"])
    expect(() => csvCells('"1"' + suffix + ",tail")).toThrow();
  expect(() => csvAdapter.parse(csv([line]).replace('"1"', '"1"0'))).toThrow();
  expect(() =>
    csvAdapter.parse(csv([line]).replace('"1170207"', '"1170207"5')),
  ).toThrow();
});
it("accepts quoted commas, escaped quotes, CRLF, quoted newlines and EOF", () => {
  expect(csvCells('"a,b","say ""hello"""\r\n"line\nbreak",tail')).toEqual([
    ["a,b", 'say "hello"'],
    ["line\nbreak", "tail"],
  ]);
  expect(csvCells('"last"')).toEqual([["last"]]);
  expect(csvCells('"a\r\nb",c\r\n')).toEqual([["a\r\nb", "c"]]);
  const data = [...line];
  data[14] = JSON.stringify(
    [{ cardId: "a", name: "fixture card", count: 60 }],
    null,
    2,
  );
  expect(
    csvAdapter.parse(csv([data])).events[0].results[0].cards![0].count,
  ).toBe(60);
});
