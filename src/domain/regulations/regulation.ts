export const marks = Array.from({ length: 26 }, (_, i) =>
  String.fromCharCode(65 + i),
);
export function formatOf(environment: unknown) {
  return environment &&
    typeof environment === "object" &&
    "format" in environment &&
    environment.format === "エクストラ"
    ? "エクストラ"
    : "スタンダード";
}
