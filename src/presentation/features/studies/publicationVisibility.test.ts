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
it("separates explicit draft and irreversible publication from the current audience", () => {
  const completed = { ...privateStudy, publication_state: "published" };
  expect(
    studyVisibility({ ...completed, publication_state: "draft" }, "me", [])
      .label,
  ).toBe("下書き");
  expect(studyVisibility(completed, "me", [])).toMatchObject({
    label: "公開済み",
    audience: "現在は自分のみ",
  });
  const grants = [{ id: "g", document_id: "d", practice_id: "p" }];
  expect(
    studyVisibility(completed, "me", grants, true, {
      practices: [],
      participants: [],
    }),
  ).toMatchObject({
    label: "公開済み",
    audience: "共有先を再確認してください",
  });
  expect(
    studyVisibility(completed, "me", grants, true, {
      practices: [{ id: "p" }],
      participants: [{ id: "s", practice_id: "p", user_id: "me" }],
    }),
  ).toMatchObject({
    label: "公開済み",
    audience: "共有設定あり・現在は自分のみ",
  });
  expect(
    studyVisibility(completed, "me", grants, true, {
      practices: [{ id: "p" }],
      participants: [{ id: "s", practice_id: "p", user_id: "other" }],
    }).label,
  ).toBe("共有中");
});
