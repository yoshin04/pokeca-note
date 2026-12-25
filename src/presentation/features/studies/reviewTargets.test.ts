import { expect, it } from "vitest";
import { reviewTargets } from "./reviewTargets";
it("keeps self, content version and practice visibility separate", () => {
  const document = {
    id: "d",
    owner: "owner",
    scope: "core",
    content_version: 2,
  };
  const tables: Record<string, Record<string, unknown>[]> = {
    participants: [{ user_id: "me", practice_id: "p" }],
    practices: [
      { id: "p", title: "P" },
      { id: "hidden", title: "Hidden" },
    ],
    practice_studies: [
      { document_id: "d", practice_id: "p" },
      { document_id: "d", practice_id: "hidden" },
    ],
    study_review_states: [
      {
        method: "lgtm",
        document_id: "d",
        user_id: "other",
        content_version: 2,
        practice_id: null,
      },
      {
        method: "lgtm",
        document_id: "d",
        user_id: "me",
        content_version: 1,
        practice_id: null,
      },
      {
        document_id: "d",
        user_id: "me",
        content_version: 2,
        practice_id: "p",
        method: "lgtm",
      },
    ],
  };
  const rows = (n: string) =>
    (tables[n] ?? []) as { id: string; [key: string]: unknown }[];
  expect(reviewTargets(document, "me", "core", rows)).toEqual([
    { practiceId: null, label: "座学の原本", reviewed: false },
    { practiceId: "p", label: "P", reviewed: true },
  ]);
  expect(reviewTargets(document, "me", "guest", rows)).toEqual([
    { practiceId: "p", label: "P", reviewed: true },
  ]);
  expect(reviewTargets(document, "owner", "admin", rows)).toEqual([]);
  expect(
    reviewTargets({ ...document, title: "renamed" }, "me", "core", rows)[1]
      .reviewed,
  ).toBe(true);
});
