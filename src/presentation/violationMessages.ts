import { DomainViolation } from "../domain/shared/rule-violation";
import type { ViolationCode } from "../domain/shared/rule-violation";
const messages: Record<ViolationCode, string> = {
  "pokemon.limit": "代表ポケモンは最大2匹です",
  "pokemon.identity": "代表ポケモンのIDと名前を確認してください",
  "pokemon.duplicate": "同じポケモンは重複できません",
  "practice.invalid-time": "日時が不正です",
  "practice.time-order": "終了は開始より後にしてください",
};
export function userMessage(error: unknown) {
  return error instanceof DomainViolation
    ? messages[error.code]
    : error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error
        ? String(error.message)
        : String(error);
}
