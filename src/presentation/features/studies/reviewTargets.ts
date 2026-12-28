import type { StoredRecord } from "../../../application/records/stored-record";
export type ReviewTarget = {
  practiceId: string | null;
  label: string;
  reviewed: boolean;
};
/** Client presentation only; RLS and can_review_study remain authoritative. */
export function reviewTargets(
  document: StoredRecord,
  user: string,
  role: string,
  rows: (name: string) => StoredRecord[],
): ReviewTarget[] {
  if (
    document.owner === user ||
    document.published === false ||
    document.publication_state === "draft"
  )
    return [];
  const attends = (id: unknown) =>
    rows("participants").some(
      (p) => p.user_id === user && p.practice_id === id,
    );
  const contexts: { practiceId: string | null; label: string }[] = [];
  if (
    (document.scope === "core" && ["core", "admin"].includes(role)) ||
    (document.scope === "practice" && attends(document.practice_id))
  )
    contexts.push({
      practiceId: null,
      label: document.snapshot ? "旧固定版" : "座学の原本",
    });
  if (!document.snapshot)
    for (const grant of rows("practice_studies").filter(
      (g) => g.document_id === document.id && attends(g.practice_id),
    )) {
      const id = String(grant.practice_id);
      contexts.push({
        practiceId: id,
        label: String(
          rows("practices").find((p) => p.id === id)?.title ?? "参加中の練習回",
        ),
      });
    }
  return contexts.map((context) => ({
    ...context,
    reviewed: rows("study_review_states").some(
      (r) =>
        r.user_id === user &&
        r.method === "lgtm" &&
        r.document_id === document.id &&
        (r.practice_id ?? null) === context.practiceId &&
        r.content_version === document.content_version,
    ),
  }));
}
