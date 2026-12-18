import type { Row } from "./domain";
export function formatOf(environment: Row | undefined) {
  return environment?.format === "エクストラ" ? "エクストラ" : "スタンダード";
}
