import { fulfillsPracticeStudy } from "../../../domain/practices/study-submission";
import type { StoredRecord } from "../../../application/records/stored-record";
/** Submission means an explicit reference share of a saved, owned original for this pair. */
export function practiceSubmission(
  practiceId: string,
  user: string,
  rows: (table: string) => StoredRecord[],
) {
  const plan = rows("practice_plans").find(
    (p) => p.practice_id === practiceId && p.user_id === user,
  );
  const submitted =
    plan?.status === "submitted" &&
    !!plan.used_type_id &&
    !!plan.opponent_type_id;
  const practice = rows("practices").find((p) => p.id === practiceId);
  const matched =
    !!submitted &&
    !!practice &&
    rows("documents").some((d) => {
      const m = d.metadata as
        | { used_type?: { id?: string }; opponent_type?: { id?: string } }
        | undefined;
      return fulfillsPracticeStudy(
        {
          practiceId,
          memberId: user,
          environmentId: String(practice.environment_id ?? ""),
          usedDeckTypeId: String(plan.used_type_id),
          opponentDeckTypeId: String(plan.opponent_type_id),
        },
        {
          ownerId: String(d.owner),
          environmentId: String(d.environment_id ?? ""),
          original: !d.snapshot,
          available: d.published !== false,
          usedDeckTypeId: m?.used_type?.id,
          opponentDeckTypeId: m?.opponent_type?.id,
          sharedPracticeIds: rows("practice_studies")
            .filter((g) => g.document_id === d.id)
            .map((g) => String(g.practice_id)),
        },
      );
    });
  return {
    plan,
    matched,
    message: !submitted
      ? "使用・対面デッキの予定を提出し、対応する座学をこの回へ提出してください。"
      : !matched
        ? "この使用・対面デッキに対応する座学を、この回へ提出してください。"
        : "対応する座学をこの回へ提出済みです。",
  };
}
