import type { Row } from "./domain";
export const typeSeeds: Row[] = [
  ["1", "ドラパルト", "", "ドラパルト", "ド"],
  ["2", "ドラパルト", "ボムドラパ", "ボムドラパ", "ド"],
  ["3", "ドラパルト", "バシャドラパ", "バシャドラパ", "ド"],
  ["4", "ドラパルト", "クラハンドラパ", "クラハンドラパ", "ド"],
  ["5", "タケルライコ", "", "タケルライコ", "ラ"],
].map(([id, family, variant, name, icon]) => ({
  id: `60000000-0000-0000-0000-${id.padStart(12, "0")}`,
  owner: null,
  family,
  variant,
  name,
  icon,
  pokemon_id: id === "3" ? 257 : id === "5" ? 1021 : 887,
  pokemon_name:
    id === "3" ? "バシャーモ" : id === "5" ? "タケルライコ" : "ドラパルト",
  pokemon_source: "pokeapi-sprites",
  representative_pokemon:
    id === "2"
      ? [
          { id: 887, name: "ドラパルト" },
          { id: 477, name: "ヨノワール" },
        ]
      : [
          {
            id: id === "3" ? 257 : id === "5" ? 1021 : 887,
            name:
              id === "3"
                ? "バシャーモ"
                : id === "5"
                  ? "タケルライコ"
                  : "ドラパルト",
          },
        ],
}));
export const typeLabel = (type: Row | undefined) =>
  type
    ? `${String(type.family)}${type.variant ? " / " + String(type.variant) : ""}`
    : "";
export function selectedType(
  doc: Row | undefined,
  side: "used" | "opponent",
  types: Row[],
  legacyDecks: Row[] = [],
): Row | undefined {
  const m = (doc?.metadata ?? {}) as Record<string, unknown>;
  const saved = m[side + "_type"] as Row | undefined;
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
    legacyDecks.find((d) => d.id === m[key])) as Row | undefined;
  const found =
    types.find((t) => t.id === m[key]) ??
    types.find((t) => typeLabel(t) === m[labelKey]);
  if (found)
    return {
      ...found,
      name: String(legacy?.variant || legacy?.family || found.name),
    };
  const label = String(m[labelKey] ?? "");
  if (!label && !legacy) return undefined;
  const [family, ...variant] = label.split(/\s*[/／]\s*/);
  return {
    id: String(m[key] ?? `legacy-${side}`),
    family: legacy?.family ?? family,
    variant: legacy?.variant ?? variant.join(" / "),
    name: legacy?.variant || legacy?.family || variant.join(" / ") || family,
    icon: String(legacy?.mascot || "◈").slice(0, 8),
  };
}
