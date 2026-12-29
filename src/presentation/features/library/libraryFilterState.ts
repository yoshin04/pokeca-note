// ASCII URL transport; retired study conditions never become hidden filters.
function record(value: string | null): Record<string, unknown> {
  if (!value || value.length > 32000 || !/^(?:[0-9a-f]{2})+$/.test(value))
    return {};
  try {
    const parsed: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(value.match(/.{2}/g)!, (x) => parseInt(x, 16)),
      ),
    );
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
export function decodeLibraryState(
  value: string | null,
): Record<string, string> {
  const parsed = record(value);
  return Object.fromEntries(
    ["query", "from"].flatMap((key) => {
      const v = parsed[key];
      return typeof v === "string" &&
        v.length <= 2000 &&
        v !== "" &&
        !(key === "from" && v === "\u0000all")
        ? [[key, v]]
        : [];
    }),
  );
}
export function encodeLibraryState(value: Record<string, string>) {
  const safe = Object.fromEntries(
    ["query", "from"].flatMap((key) =>
      typeof value[key] === "string" &&
      value[key] &&
      !(key === "from" && value[key] === "\u0000all")
        ? [[key, value[key]]]
        : [],
    ),
  );
  return Array.from(new TextEncoder().encode(JSON.stringify(safe)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
const formats: Record<string, string> = {
  standard: "スタンダード",
  expanded: "エクストラ",
  all: "",
};
export function decodePracticeFormat(
  value: string | null,
  legacy: string | null,
) {
  if (value !== null && Object.hasOwn(formats, value)) return formats[value];
  const old = record(legacy).format;
  return typeof old === "string" && Object.values(formats).includes(old)
    ? old
    : "スタンダード";
}
export const encodePracticeFormat = (value: string) =>
  Object.keys(formats).find((k) => formats[k] === value) ?? "standard";
export function normalizeStudyFilterURL(input: URL) {
  const url = new URL(input),
    legacy = url.searchParams.get("library");
  if (legacy === null) return url;
  const practice = url.searchParams.get("practiceFormat");
  if (
    !Object.hasOwn(formats, practice ?? "") &&
    (practice !== null || Object.hasOwn(record(legacy), "format"))
  )
    url.searchParams.set(
      "practiceFormat",
      encodePracticeFormat(decodePracticeFormat(null, legacy)),
    );
  url.searchParams.set(
    "library",
    encodeLibraryState(decodeLibraryState(legacy)),
  );
  return url;
}
