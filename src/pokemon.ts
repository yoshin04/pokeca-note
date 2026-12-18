export type PokemonChoice = { id: number; name: string; english?: string };
export const SPRITES_REVISION = "d7b009d97244ac1454f6ef44ed808ad5b9f8edab";
export function validPokemonId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= 20000
  );
}
export function allowedSpriteURL(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "raw.githubusercontent.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      new RegExp(
        `^/PokeAPI/sprites/${SPRITES_REVISION}/sprites/pokemon/[1-9][0-9]{0,4}\\.png$`,
      ).test(url.pathname)
    );
  } catch {
    return false;
  }
}
export const remoteSpriteURL = (id: number) => {
  if (!validPokemonId(id)) throw Error("invalid Pokemon id");
  return `https://raw.githubusercontent.com/PokeAPI/sprites/${SPRITES_REVISION}/sprites/pokemon/${id}.png`;
};
export function localSpritePath(id: unknown, enabled = true) {
  return enabled && validPokemonId(id)
    ? `/__pokemon/sprites/${id}.png`
    : undefined;
}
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
export function pokemonNames(type: Record<string, unknown>) {
  return pokemonChoices(type)
    .map((p) => p.name)
    .join("＋");
}
export function validatePokemonChoices(value: unknown): PokemonChoice[] {
  if (!Array.isArray(value) || value.length > 2)
    throw Error("代表ポケモンは最大2匹です");
  const seen = new Set<number>();
  return value.map((p) => {
    if (
      !p ||
      !validPokemonId(p.id) ||
      typeof p.name !== "string" ||
      !p.name.trim() ||
      p.name.length > 100
    )
      throw Error("代表ポケモンのIDと名前を確認してください");
    if (seen.has(p.id)) throw Error("同じポケモンは重複できません");
    seen.add(p.id);
    return { id: p.id, name: p.name };
  });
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
export function searchPokemon(catalog: PokemonChoice[], query: string) {
  const normalized = query
    .trim()
    .toLocaleLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  return catalog
    .filter((p) =>
      `${p.name} ${p.english ?? ""} ${p.id}`
        .toLocaleLowerCase()
        .includes(normalized),
    )
    .slice(0, 12);
}
