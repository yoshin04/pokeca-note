export function plainText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; content?: unknown[] };
  return n.text ?? (n.content ?? []).map(plainText).join("\n");
}
