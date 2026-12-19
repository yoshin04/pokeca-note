import type { StoredRecord } from "../../../application/records/stored-record";
export const deckParts = (value: unknown) => {
  const [family = "", ...rest] = String(value ?? "").split(/\s*[/／]\s*/);
  return { family, variant: rest.join(" / ") };
};
export function taxonomy(documents: StoredRecord[], decks: StoredRecord[]) {
  const map = new Map<string, Set<string>>();
  const add = (family: string, variant: string) => {
    if (!family) return;
    const set = map.get(family) ?? new Set<string>();
    if (variant) set.add(variant);
    map.set(family, set);
  };
  for (const deck of decks)
    add(String(deck.family ?? ""), String(deck.variant ?? ""));
  for (const doc of documents) {
    const m = doc.metadata as Record<string, unknown>;
    for (const key of ["from", "to"]) {
      const p = deckParts(m?.[key]);
      add(p.family, p.variant);
    }
  }
  return map;
}
