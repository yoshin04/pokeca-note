import { pokemonChoices } from "../../../application/pokemonRecords";
import type { PokemonChoice } from "../../../domain/decks/representative-pokemon";
export function pokemonNames(type: Record<string, unknown>) {
  return pokemonChoices(type)
    .map((p) => p.name)
    .join("＋");
}
export function searchPokemon(catalog: PokemonChoice[], query: string) {
  const normalized = query
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  return catalog
    .filter((p) =>
      `${p.name} ${p.english ?? ""} ${p.id}`
        .normalize("NFKC")
        .toLocaleLowerCase()
        .includes(normalized),
    )
    .slice(0, 12);
}
