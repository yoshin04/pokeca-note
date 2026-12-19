import { expect, it } from "vitest";
import {
  allowedSpriteURL,
  localSpritePath,
  remoteSpriteURL,
} from "../../../infrastructure/spriteSource";
import { pokemonChoices } from "../../../application/pokemonRecords";
import { searchPokemon } from "./pokemonViewModel";
import { validatePokemonChoices } from "../../../domain/decks/representative-pokemon";
it("permits only pinned HTTPS PNG source and ignores arbitrary URLs", () => {
  const good = remoteSpriteURL(887);
  expect(allowedSpriteURL(good)).toBe(true);
  for (const bad of [
    good.replace(
      "raw.githubusercontent.com",
      "raw.githubusercontent.com.evil.test",
    ),
    good.replace("https:", "http:"),
    good + "?token=x",
    good.replace(".png", ".svg"),
    "javascript:alert(1)",
    "data:image/svg+xml,<svg/>",
    "https://user:pass@raw.githubusercontent.com/PokeAPI/sprites/x/sprites/pokemon/887.png",
  ])
    expect(allowedSpriteURL(bad)).toBe(false);
  expect(localSpritePath("https://evil.test/x")).toBeUndefined();
  expect(localSpritePath(887, false)).toBeUndefined();
  expect(localSpritePath(887)).toBe("/__pokemon/sprites/887.png");
});
it("searches Japanese, hiragana and English names", () => {
  const list = [
    { id: 887, name: "ドラパルト", english: "Dragapult" },
    { id: 1021, name: "タケルライコ", english: "Raging Bolt" },
  ];
  expect(searchPokemon(list, "どらぱ")[0].id).toBe(887);
  expect(searchPokemon(list, "たける")[0].id).toBe(1021);
  expect(searchPokemon(list, "dragapult")[0].name).toBe("ドラパルト");
});

it("preserves a single legacy icon and validates ordered pairs", () => {
  expect(
    pokemonChoices({ pokemon_id: 887, pokemon_name: "ドラパルト" }),
  ).toEqual([{ id: 887, name: "ドラパルト" }]);
  const pair = [
    { id: 477, name: "ヨノワール" },
    { id: 887, name: "ドラパルト" },
  ];
  expect(validatePokemonChoices(pair)).toEqual(pair);
  expect(() => validatePokemonChoices([...pair, pair[0]])).toThrow(
    "pokemon.limit",
  );
  expect(() => validatePokemonChoices([pair[0], pair[0]])).toThrow(
    "pokemon.duplicate",
  );
});
