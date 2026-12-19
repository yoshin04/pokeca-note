import { pokemonChoices } from "../../../application/pokemonRecords";
import type { PokemonChoice } from "../../../domain/decks/representative-pokemon";
export function pokemonNames(type: Record<string, unknown>) {
  return pokemonChoices(type)
    .map((p) => p.name)
    .join("＋");
}
export const normalizePokemonSearch = (text: string) =>
  text
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/メガ(?:シンカ|進化)(?:ポケモン)?/g, "メガ")
    .replace(/(?:ポケモン)?(?:カード)?(?:ex|ｅｘ)$/i, "")
    .trim();

export function pokemonSearchText(pokemon: PokemonChoice) {
  return normalizePokemonSearch(
    `${pokemon.name} ${pokemon.english ?? ""} ${pokemon.id}`,
  );
}
export function searchPokemon(catalog: PokemonChoice[], query: string) {
  const terms = normalizePokemonSearch(query).split(/\s+/).filter(Boolean);
  return catalog.filter((pokemon) =>
    terms.every((term) => pokemonSearchText(pokemon).includes(term)),
  );
}
