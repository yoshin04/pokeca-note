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
it("finds mega aliases and all matches beyond the inline twelve, retaining distinct IDs", () => {
  const list = Array.from({ length: 20 }, (_, index) => ({
    id: 10001 + index,
    name: `メガ検証${index}`,
    english: `fixture-${index}-mega`,
  }));
  list.push({
    id: 10034,
    name: "メガリザードンX",
    english: "charizard-mega-x",
  });
  list.push({
    id: 10035,
    name: "メガリザードンY",
    english: "charizard-mega-y",
  });
  for (const query of ["メガ", "メガシンカ", "メガ進化", "めがしんかぽけもん"])
    expect(searchPokemon(list, query)).toHaveLength(22);
  for (const query of [
    "リザードン",
    "りざーどん",
    "メガリザードン",
    "メガリザードンex",
    "メガシンカ リザードン",
  ])
    expect(searchPokemon(list, query).map((row) => row.id)).toEqual([
      10034, 10035,
    ]);
});
