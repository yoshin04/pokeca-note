import { expect, it } from "vitest";
import {
  decodeLibraryState,
  encodeLibraryState,
  decodePracticeFormat,
  normalizeStudyFilterURL,
} from "./libraryFilterState";
const legacy = (value: unknown) =>
  Array.from(new TextEncoder().encode(JSON.stringify(value)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
it("retains exact Unicode query/family through ASCII URLs and drops retired fields", () => {
  const old = {
    from: "ドラパルト",
    fromVariant: "ボム / 特別",
    env: "env-123",
    query: "手札😀",
    format: "エクストラ",
    to: "相手",
    kind: "video",
    status: "未検証",
  };
  expect(decodeLibraryState(legacy(old))).toEqual({
    query: "手札😀",
    from: "ドラパルト",
  });
  expect(decodeLibraryState(encodeLibraryState(old))).toEqual({
    query: "手札😀",
    from: "ドラパルト",
  });
  expect(encodeLibraryState(old)).toMatch(/^[a-f0-9]+$/);
  expect(
    decodeLibraryState(legacy({ from: "\u0000all", format: "スタンダード" })),
  ).toEqual({});
  expect(decodeLibraryState(null)).toEqual({});
});
it("rejects malformed/oversized/non-string data without hidden defaults", () => {
  for (const value of [
    "z",
    "f",
    "00",
    "a".repeat(32002),
    legacy([]),
    legacy(null),
  ])
    expect(decodeLibraryState(value)).toEqual({});
  expect(
    decodeLibraryState(legacy({ query: 3, from: { x: 1 }, env: "safe" })),
  ).toEqual({});
  expect(
    decodeLibraryState(legacy({ query: "x".repeat(2001), from: "safe" })),
  ).toEqual({ from: "safe" });
});
it("normalizes old study URLs without adding history or changing practice format meaning", () => {
  const url = new URL(
    "https://example.invalid/?keep=1&library=" +
      legacy({
        query: "手札",
        from: "\u0000all",
        format: "エクストラ",
        to: "unknown",
        env: "old",
      }) +
      "#/studies",
  );
  const next = normalizeStudyFilterURL(url);
  expect(decodeLibraryState(next.searchParams.get("library"))).toEqual({
    query: "手札",
  });
  expect(next.hash).toBe("#/studies");
  expect(next.searchParams.get("keep")).toBe("1");
  expect(next.searchParams.get("practiceFormat")).toBe("expanded");
  expect(normalizeStudyFilterURL(next).href).toBe(next.href);
  expect(
    decodePracticeFormat(
      next.searchParams.get("practiceFormat"),
      next.searchParams.get("library"),
    ),
  ).toBe("エクストラ");
  expect(decodePracticeFormat("all", legacy({ format: "エクストラ" }))).toBe(
    "",
  );
  expect(decodePracticeFormat(null, null)).toBe("スタンダード");
});
