import { DomainViolation } from "../domain/shared/rule-violation";
import type { ViolationCode } from "../domain/shared/rule-violation";
const messages: Record<ViolationCode, string> = {
  "pokemon.limit": "代表ポケモンは最大2匹です",
  "pokemon.identity": "代表ポケモンのIDと名前を確認してください",
  "pokemon.duplicate": "同じポケモンは重複できません",
  "practice.invalid-time": "日時が不正です",
  "practice.time-order": "終了は開始より後にしてください",
};
const serviceMessages: Record<string, string> = {
  forbidden:
    "この操作を行う権限がありません。参加状況や共有先を確認してください。",
  "invalid or stale anchor":
    "引用元の本文が変わっています。再読込して文章を選択し直してください。",
  "invalid quote": "引用する文章を確認して、選択し直してください。",
  "invalid scene boundary":
    "旧ターンの関連を確認できません。再読込してください。",
  "invalid scenes": "ターン記録の形式を確認してください。",
  "conflicting review request":
    "前回と異なるコメント内容で再送されています。再読込前に入力を控えてください。",
  "invalid action": "操作を確認して、もう一度お試しください。",
  "invalid invite": "招待が無効です。有効な招待リンクを確認してください。",
  "invalid role": "選択した役割を確認してください。",
  "self role changes forbidden":
    "自分の役割は変更できません。別の管理者に依頼してください。",
  "unmapped image": "画像の関連を確認できません。画像を選び直してください。",
  "Failed to fetch":
    "通信できませんでした。接続を確認して再試行してください。入力は画面に残っています。",
  "Failed to fetch dynamically imported module":
    "画面を読み込めませんでした。接続を確認して再読込してください。",
};
/** Translate only known service errors; never rewrite document or comment content. */
export function userMessage(error: unknown) {
  if (error instanceof DomainViolation) return messages[error.code];
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error
        ? String(error.message)
        : String(error);
  return serviceMessages[message] ?? message;
}
