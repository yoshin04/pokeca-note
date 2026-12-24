import { expect, it } from "vitest";
import { decodeLibraryState, encodeLibraryState } from "./libraryFilterState";
it("retains exact Unicode classifications and IDs through ASCII URL state", () => {
  const state = {
    from: "ドラパルト",
    fromVariant: "ボム / 特別",
    env: "env-123",
    query: "手札😀",
  };
  const token = encodeLibraryState(state);
  expect(token).toMatch(/^[a-f0-9]+$/);
  expect(decodeLibraryState(token)).toEqual(state);
});
it("rejects malformed, oversized and non-string URL data without breaking the library", () => {
  for (const value of [
    "z",
    "f",
    "00",
    encodeLibraryState({} as Record<string, string>).slice(1),
    "a".repeat(32002),
  ])
    expect(decodeLibraryState(value)).toEqual({});
  expect(
    decodeLibraryState(
      encodeLibraryState({
        query: 3,
        from: { x: 1 },
        env: "safe",
      } as unknown as Record<string, string>),
    ),
  ).toEqual({ env: "safe" });
  expect(decodeLibraryState(null)).toEqual({ format: "スタンダード" });
});
