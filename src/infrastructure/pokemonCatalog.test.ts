import { afterEach, expect, it, vi } from "vitest";
import {
  createPokemonCatalog,
  parseSpeciesNames,
  SPECIES_NAMES_URL,
  CATALOG_URLS,
  parsePublicCatalog,
  NAMES_REVISION,
} from "./pokemonCatalog";
const csv =
  "pokemon_species_id,local_language_id,name,genus\n887,1,ドラパルト,ステルスポケモン\n887,9,Dragapult,Stealth Pokémon\n477,1,ヨノワール,てづかみポケモン\n477,9,Dusknoir,Gripper Pokémon\n";
const pokemon =
  "id,identifier,species_id\n10034,charizard-mega-x,887\n10035,charizard-mega-y,887\n";
const forms =
  "id,identifier,form_identifier,pokemon_id,introduced_in_version_group_id,is_default,is_battle_only,is_mega\n10134,charizard-mega-x,mega-x,10034,15,1,1,1\n10135,charizard-mega-y,mega-y,10035,15,1,1,1\n";
const formNames =
  "pokemon_form_id,local_language_id,form_name,pokemon_name\n10134,1,メガリザードンＸ,\n10135,1,メガリザードンＹ,\n";
const texts = [csv, pokemon, forms, formNames];
const remote = (url: string) =>
  Promise.resolve(new Response(texts[CATALOG_URLS.indexOf(url)]));
it("joins mega forms to variety sprite IDs, preserving existing IDs and separating X/Y", () => {
  expect(parsePublicCatalog(texts).slice(2)).toEqual([
    { id: 10034, name: "メガリザードンX", english: "charizard-mega-x" },
    { id: 10035, name: "メガリザードンY", english: "charizard-mega-y" },
  ]);
  expect(parsePublicCatalog(texts)[1].id).toBe(887);
  expect(() =>
    parsePublicCatalog([
      csv,
      pokemon.replace(",887", ",999"),
      forms,
      formNames,
    ]),
  ).toThrow();
  expect(() =>
    parsePublicCatalog([
      csv,
      pokemon,
      forms,
      formNames.replace("10134,1", "10134,9"),
    ]),
  ).toThrow();
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("parses Japanese/English public names with CSV quoting and validates identity", () => {
  expect(parseSpeciesNames(csv)).toEqual([
    { id: 477, name: "ヨノワール", english: "Dusknoir" },
    { id: 887, name: "ドラパルト", english: "Dragapult" },
  ]);
  expect(
    parseSpeciesNames(
      csv.replace(
        "Dragapult,Stealth Pokémon",
        '"Drag,apult","Stealth, Pokémon"',
      ),
    )[1].english,
  ).toBe("Drag,apult");
  for (const text of [
    "bad",
    csv.replace("887,1", "0,1"),
    csv.replace("ドラパルト", '"unfinished'),
  ])
    expect(() => parseSpeciesNames(text)).toThrow();
});
it("production fetches pinned public names once, caches them, and returns external sprite URLs", async () => {
  const cache = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => cache.set(key, value),
  });
  const fetcher = vi.fn(remote);
  vi.stubGlobal("fetch", fetcher);
  const catalog = createPokemonCatalog(false);
  await Promise.all([catalog.load(), catalog.load()]);
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(fetcher).toHaveBeenCalledWith(
    SPECIES_NAMES_URL,
    expect.objectContaining({
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "force-cache",
    }),
  );
  expect(catalog.spritePath(887)).toMatch(
    /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/[a-f0-9]{40}\/sprites\/pokemon\/887\.png$/,
  );
  expect(catalog.spritePath("https://example.invalid/image")).toBeUndefined();
  await createPokemonCatalog(false).load();
  expect(fetcher).toHaveBeenCalledTimes(4);
});
it("storage denial does not disable lookup, and a failed fetch can be retried", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw Error("denied");
    },
    setItem: () => {
      throw Error("denied");
    },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValueOnce(Error("offline")).mockImplementation(remote),
  );
  const catalog = createPokemonCatalog(false);
  await expect(catalog.load()).rejects.toThrow("offline");
  await expect(catalog.load()).resolves.toHaveLength(4);
});
it("automatically replaces fresh species-only legacy caches without touching saved decks", async () => {
  const cache = new Map<string, string>([
    [
      "pokeca-pokemon-names-8ad646541e6b13fd4a51734ea7444bfd4da224be",
      JSON.stringify({ at: Date.now(), rows: parseSpeciesNames(csv) }),
    ],
    [
      `pokeca-pokemon-names-mega-v2-${NAMES_REVISION}`,
      JSON.stringify({ at: Date.now(), rows: parseSpeciesNames(csv) }),
    ],
    [
      `pokeca-pokemon-names-mega-v3-${NAMES_REVISION}`,
      JSON.stringify({
        schema: 3,
        revision: NAMES_REVISION,
        at: Date.now(),
        megaCount: 0,
        rows: parseSpeciesNames(csv),
      }),
    ],
    ["pokeca-demo-v1", "private fixture sentinel"],
  ]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => cache.set(key, value),
  });
  const fetcher = vi.fn(remote);
  vi.stubGlobal("fetch", fetcher);
  const [first, second] = await Promise.all([
    createPokemonCatalog().load(),
    createPokemonCatalog().load(),
  ]);
  expect(first.some((row) => row.id === 10034)).toBe(true);
  expect(second).toEqual(first);
  expect(cache.get("pokeca-demo-v1")).toBe("private fixture sentinel");
  expect([...cache.keys()].some((key) => key.includes("mega-v3"))).toBe(true);
  const calls = fetcher.mock.calls.length;
  await createPokemonCatalog().load();
  expect(fetcher).toHaveBeenCalledTimes(calls);
});
it("upgrades the development species cache and uses variety sprites for megas", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url === "/__pokemon/catalog"
        ? Promise.resolve(Response.json(parseSpeciesNames(csv)))
        : remote(url),
    ),
  );
  const catalog = createPokemonCatalog(true);
  expect((await catalog.load()).some((row) => row.id === 10034)).toBe(true);
  expect(catalog.spritePath(10034)).toContain("/10034.png");
});
