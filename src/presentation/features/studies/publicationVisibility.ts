import type { StoredRecord } from "../../../application/records/stored-record";
export type StudyVisibility = {
  state: "draft" | "preparing" | "private" | "public" | "shared" | "unknown";
  label: string;
  audience: string;
};
/** Business lifecycle and current audience are separate; internal published remains preparation only. */
export function studyVisibility(
  document: StoredRecord,
  user: string,
  shares: StoredRecord[],
  sharesComplete = true,
  currentAudience?: { practices: StoredRecord[]; participants: StoredRecord[] },
): StudyVisibility {
  if (document.published === false)
    return { state: "preparing", label: "準備中", audience: "自分のみ" };
  if (document.publication_state === "draft")
    return { state: "draft", label: "下書き", audience: "自分のみ" };
  const grants = shares.filter((s) => s.document_id === document.id);
  const knownRound = (id: unknown) =>
    currentAudience?.practices.some((p) => p.id === id);
  const otherParticipant = (id: unknown) =>
    currentAudience?.participants.some(
      (p) => p.practice_id === id && p.user_id !== document.owner,
    );
  const shared = grants.some(
    (g) =>
      !currentAudience ||
      (knownRound(g.practice_id) && otherParticipant(g.practice_id)),
  );
  const unknownShare = Boolean(
    currentAudience && grants.some((g) => !knownRound(g.practice_id)),
  );
  if (document.scope === "core")
    return {
      state: "public",
      label: "公開中",
      audience: shared ? "コアメンバー・練習参加者" : "コアメンバー",
    };
  if (
    document.publication_state === "published" &&
    currentAudience &&
    document.scope !== "core" &&
    !shared &&
    (grants.length || document.scope === "practice")
  )
    return {
      state: unknownShare ? "unknown" : "private",
      label: "公開済み",
      audience: unknownShare
        ? "共有先を再確認してください"
        : "共有設定あり・現在は自分のみ",
    };
  if (document.scope === "practice" || shared)
    return { state: "shared", label: "共有中", audience: "練習参加者" };
  if (document.scope === "private" && document.owner !== user)
    return { state: "shared", label: "共有中", audience: "共有先の参加者" };
  if (document.scope === "private" && sharesComplete)
    return {
      state: "private",
      label:
        document.publication_state === "published" ? "公開済み" : "自分のみ",
      audience:
        document.publication_state === "published" ? "現在は自分のみ" : "",
    };
  return {
    state: "unknown",
    label: "保存済み",
    audience: "共有状況を再取得してください",
  };
}
