import type { StoredRecord } from "../../../application/records/stored-record";
export const typeLabel = (type: StoredRecord | undefined) =>
  type
    ? `${String(type.family)}${type.variant ? " / " + String(type.variant) : ""}`
    : "";
export function selectedType(
  doc: StoredRecord | undefined,
  side: "used" | "opponent",
  types: StoredRecord[],
  legacyDecks: StoredRecord[] = [],
): StoredRecord | undefined {
  const m = (doc?.metadata ?? {}) as Record<string, unknown>;
  const saved = m[side + "_type"] as StoredRecord | undefined;
  if (saved) {
    const live = types.find((t) => t.id === saved.id);
    if (
      !("pokemon_id" in saved) &&
      live &&
      live.name === saved.name &&
      live.family === saved.family &&
      live.variant === saved.variant
    )
      return {
        ...saved,
        pokemon_id: live.pokemon_id,
        pokemon_name: live.pokemon_name,
        pokemon_source: live.pokemon_source,
        representative_pokemon: live.representative_pokemon,
      };
    return saved;
  }
  const key = side === "used" ? "deck" : "opponent",
    labelKey = side === "used" ? "from" : "to";
  const legacy = (m[key + "Snapshot"] ??
    legacyDecks.find((d) => d.id === m[key])) as StoredRecord | undefined;
  const found =
    types.find((t) => t.id === m[key]) ??
    types.find((t) => typeLabel(t) === m[labelKey]);
  if (found)
    return {
      ...found,
      environment_id: legacy?.environment_id ?? null,
      name: String(legacy?.variant || legacy?.family || found.name),
    };
  const label = String(m[labelKey] ?? "");
  if (!label && !legacy) return undefined;
  const [family, ...variant] = label.split(/\s*[/／]\s*/);
  return {
    id: String(m[key] ?? `legacy-${side}`),
    environment_id: legacy?.environment_id ?? null,
    family: legacy?.family ?? family,
    variant: legacy?.variant ?? variant.join(" / "),
    name: legacy?.variant || legacy?.family || variant.join(" / ") || family,
    icon: String(legacy?.mascot || "◈").slice(0, 8),
  };
}
