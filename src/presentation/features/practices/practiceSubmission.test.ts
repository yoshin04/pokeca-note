import { expect, it } from "vitest";
import { practiceSubmission } from "./practiceSubmission";
import type { StoredRecord } from "../../../application/records/stored-record";
it("requires own saved original, submitted pair, and explicit grant for this practice", () => {
  const tables: Record<string, StoredRecord[]> = {
    practices: [{ id: "p", environment_id: "e" }],
    practice_plans: [
      {
        id: "plan",
        practice_id: "p",
        user_id: "me",
        used_type_id: "a",
        opponent_type_id: "b",
        status: "draft",
      },
    ],
    documents: [
      {
        id: "doc",
        owner: "me",
        environment_id: "e",
        metadata: { used_type: { id: "a" }, opponent_type: { id: "b" } },
      },
    ],
    practice_studies: [{ id: "grant", practice_id: "q", document_id: "doc" }],
  };
  const rows = (name: string) => tables[name] ?? [];
  expect(practiceSubmission("p", "me", rows).matched).toBe(false);
  tables.practice_plans[0].status = "submitted";
  expect(practiceSubmission("p", "me", rows).matched).toBe(false);
  tables.practice_studies[0].practice_id = "p";
  expect(practiceSubmission("p", "me", rows).matched).toBe(true);
  tables.practice_plans[0].opponent_type_id = "c";
  expect(practiceSubmission("p", "me", rows).matched).toBe(false);
  tables.practice_plans[0].opponent_type_id = "b";
  tables.documents[0].snapshot = true;
  expect(practiceSubmission("p", "me", rows).matched).toBe(false);
  tables.documents[0].snapshot = false;
  tables.documents[0].owner = "other";
  expect(practiceSubmission("p", "me", rows).matched).toBe(false);
});
