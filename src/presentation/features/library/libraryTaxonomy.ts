import type { StoredRecord } from "../../../application/records/stored-record";
export const UNCLASSIFIED = "\u0000unset";
export const ALL_FAMILIES = "\u0000all";
// Exact registered fields only; display labels never define a family.
export function studyDeck(
  doc: StoredRecord,
  side: "used" | "opponent",
  types: StoredRecord[],
  decks: StoredRecord[],
) {
  const m = (doc.metadata ?? {}) as Record<string, unknown>;
  const key = side === "used" ? "deck" : "opponent";
  const saved = m[side + "_type"] ?? m[key + "Snapshot"];
  const type =
    saved && typeof saved === "object"
      ? (saved as StoredRecord)
      : (types.find((t) => t.id === m[key]) ??
        decks.find((t) => t.id === m[key]));
  return {
    family:
      typeof type?.family === "string" && type.family
        ? type.family
        : UNCLASSIFIED,
    variant: String(type?.variant ?? ""),
    type,
  };
}
export function dictionary(
  documents: StoredRecord[],
  types: StoredRecord[],
  decks: StoredRecord[],
) {
  const groups = new Map<
    string,
    {
      family: string;
      count: number;
      type?: StoredRecord;
      variants: Set<string>;
    }
  >();
  for (const doc of new Map(documents.map((d) => [d.id, d])).values()) {
    const { family, variant, type } = studyDeck(doc, "used", types, decks);
    const group = groups.get(family) ?? {
      family,
      count: 0,
      type,
      variants: new Set<string>(),
    };
    group.count++;
    if (variant) group.variants.add(variant);
    groups.set(family, group);
  }
  return [...groups.values()].sort((a, b) =>
    a.family === UNCLASSIFIED
      ? 1
      : b.family === UNCLASSIFIED
        ? -1
        : a.family.localeCompare(b.family, "ja"),
  );
}
export function taxonomy(
  documents: StoredRecord[],
  types: StoredRecord[],
  decks: StoredRecord[] = [],
  sides: readonly ("used" | "opponent")[] = ["used", "opponent"],
) {
  const map = new Map<string, Set<string>>();
  for (const doc of documents)
    for (const side of sides) {
      const { family, variant } = studyDeck(doc, side, types, decks);
      const variants = map.get(family) ?? new Set<string>();
      if (variant) variants.add(variant);
      map.set(family, variants);
    }
  return map;
}
