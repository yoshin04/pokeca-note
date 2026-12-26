import { expect, it } from "vitest";
import { parseRoute, routeHash, pageLabels } from "./routes";
it("uses stable ASCII routes independently of Japanese labels and migrates legacy links", () => {
  expect(routeHash("studies")).toBe("#/studies");
  expect(routeHash("study-edit", "new")).toBe("#/studies/new");
  expect(routeHash("study-edit", "abc-123")).toBe("#/studies/abc-123/edit");
  expect(routeHash("practice-detail", "abc")).toBe("#/practices/abc");
  expect(parseRoute("#/" + encodeURIComponent("座学ライブラリ") + "/")).toEqual(
    { page: "studies", id: "" },
  );
  expect(parseRoute("#/" + encodeURIComponent("編集") + "/abc")).toEqual({
    page: "study-edit",
    id: "abc",
  });
  const old = pageLabels.studies;
  pageLabels.studies = "別の表示名";
  expect(routeHash("studies")).toBe("#/studies");
  pageLabels.studies = old;
});
it("rejects malformed, injected, unknown and query-bearing hashes", () => {
  for (const hash of [
    "#/%E0%A4%A",
    "#/studies/%2fsecret",
    "#/studies/../edit",
    "#/unknown",
    "#/studies/id/extra",
    "#/studies/new/edit",
    "#/studies?returnTo=https://example.invalid",
    "#/admin/members/extra",
  ])
    expect(parseRoute(hash)).toEqual({ page: "studies", id: "" });
});
it("preserves a practice conversation through a stable nested route", () => {
  expect(routeHash("study-detail", "doc", "practice-a")).toBe(
    "#/practices/practice-a/studies/doc",
  );
  expect(parseRoute("#/practices/practice-a/studies/doc")).toEqual({
    page: "study-detail",
    id: "doc",
    practiceId: "practice-a",
  });
  expect(parseRoute("#/practices/%2fprivate/studies/doc")).toEqual({
    page: "studies",
    id: "",
  });
});
