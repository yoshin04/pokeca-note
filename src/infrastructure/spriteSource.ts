import { validPokemonId } from "../domain/decks/representative-pokemon.ts";
export const SPRITES_REVISION = "d7b009d97244ac1454f6ef44ed808ad5b9f8edab";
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
