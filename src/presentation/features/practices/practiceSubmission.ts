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
  const matched =
    !!submitted &&
    rows("documents").some((d) => {
      const m = d.metadata as
        | { used_type?: { id?: string }; opponent_type?: { id?: string } }
        | undefined;
      return (
        d.owner === user &&
        !d.snapshot &&
        d.published !== false &&
        m?.used_type?.id === plan.used_type_id &&
        m?.opponent_type?.id === plan.opponent_type_id &&
        rows("practice_studies").some(
          (g) => g.practice_id === practiceId && g.document_id === d.id,
        )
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
