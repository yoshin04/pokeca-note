// Versioned ASCII transport IDs retain exact saved fields; no species/name inference.
const keys = [
  "query",
  "format",
  "env",
  "kind",
  "status",
  "from",
  "fromVariant",
  "to",
  "toVariant",
] as const;
export function decodeLibraryState(
  value: string | null,
): Record<string, string> {
  if (!value) return { format: "スタンダード" };
  try {
    if (value.length > 32000 || !/^(?:[0-9a-f]{2})+$/.test(value)) return {};
    const parsed: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(value.match(/.{2}/g)!, (x) => parseInt(x, 16)),
      ),
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    return Object.fromEntries(
      keys.flatMap((key) => {
        const item = (parsed as Record<string, unknown>)[key];
        return typeof item === "string" && item.length <= 2000
          ? [[key, item]]
          : [];
      }),
    );
  } catch {
    return {};
  }
}
export function encodeLibraryState(value: Record<string, string>) {
  return Array.from(new TextEncoder().encode(JSON.stringify(value)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
