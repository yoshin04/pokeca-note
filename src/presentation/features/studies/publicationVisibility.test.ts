import { it, expect } from "vitest";
import { studyVisibility } from "./publicationVisibility";
const privateStudy = {
  id: "d",
  owner: "me",
  scope: "private",
  published: true,
};
it("shows actual visibility without treating private as a draft", () => {
  expect(studyVisibility(privateStudy, "me", [])).toEqual({
    state: "private",
    label: "自分のみ",
    audience: "",
  });
  expect(
    studyVisibility(privateStudy, "me", [{ id: "s", document_id: "d" }]),
  ).toEqual({ state: "shared", label: "共有中", audience: "練習参加者" });
  expect(
    studyVisibility({ ...privateStudy, scope: "core" }, "me", []).label,
  ).toBe("公開中");
  expect(
    studyVisibility(
      { ...privateStudy, scope: "practice", snapshot: true },
      "me",
      [],
    ).label,
  ).toBe("共有中");
});
it("never calls an incomplete upload public or an indirectly readable private source self-only", () => {
  expect(
    studyVisibility(
      { ...privateStudy, scope: "core", published: false },
      "me",
      [],
    ).label,
  ).toBe("準備中");
  expect(studyVisibility(privateStudy, "other", []).label).toBe("共有中");
  expect(studyVisibility(privateStudy, "me", [], false).label).toBe("保存済み");
});
