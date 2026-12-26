import type { StoredRecord } from "../../../application/records/stored-record";
export type StudyVisibility = {
  state: "preparing" | "private" | "public" | "shared" | "unknown";
  label: string;
  audience: string;
};
/** Visibility only: published is an internal preparation flag, never a draft workflow. */
export function studyVisibility(
  document: StoredRecord,
  user: string,
  shares: StoredRecord[],
  sharesComplete = true,
): StudyVisibility {
  if (document.published === false)
    return { state: "preparing", label: "準備中", audience: "自分のみ" };
  const shared = shares.some((s) => s.document_id === document.id);
  if (document.scope === "core")
    return {
      state: "public",
      label: "公開中",
      audience: shared ? "コアメンバー・練習参加者" : "コアメンバー",
    };
  if (document.scope === "practice" || shared)
    return { state: "shared", label: "共有中", audience: "練習参加者" };
  if (document.scope === "private" && document.owner !== user)
    return { state: "shared", label: "共有中", audience: "共有先の参加者" };
  if (document.scope === "private" && sharesComplete)
    return { state: "private", label: "自分のみ", audience: "" };
  return {
    state: "unknown",
    label: "保存済み",
    audience: "共有状況を再取得してください",
  };
}
