import {
  validPokemonId,
  validatePokemonChoices,
} from "../domain/decks/representative-pokemon";
import type { PokemonChoice } from "../domain/decks/representative-pokemon";
export function pokemonChoices(type: Record<string, unknown>): PokemonChoice[] {
  if (Array.isArray(type.representative_pokemon))
    return type.representative_pokemon
      .filter((p): p is PokemonChoice =>
        Boolean(
          p &&
          typeof p === "object" &&
          validPokemonId(p.id) &&
          typeof p.name === "string",
        ),
      )
      .slice(0, 2);
  return validPokemonId(type.pokemon_id) &&
    typeof type.pokemon_name === "string"
    ? [{ id: type.pokemon_id, name: type.pokemon_name }]
    : [];
}
export function pokemonFields(choices: PokemonChoice[]) {
  choices = validatePokemonChoices(choices);
  return {
    representative_pokemon: choices.map((p) => ({ id: p.id, name: p.name })),
    pokemon_id: choices[0]?.id ?? null,
    pokemon_name: choices[0]?.name ?? null,
    pokemon_source: choices.length ? "pokeapi-sprites" : null,
  };
}
