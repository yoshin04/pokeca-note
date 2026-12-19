import { afterEach, expect, it, vi } from "vitest";
import {
  createPokemonCatalog,
  parseSpeciesNames,
  SPECIES_NAMES_URL,
} from "./pokemonCatalog";
const csv =
  "pokemon_species_id,local_language_id,name,genus\n887,1,ドラパルト,ステルスポケモン\n887,9,Dragapult,Stealth Pokémon\n477,1,ヨノワール,てづかみポケモン\n477,9,Dusknoir,Gripper Pokémon\n";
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
  const fetcher = vi.fn().mockResolvedValue(new Response(csv));
  vi.stubGlobal("fetch", fetcher);
  const catalog = createPokemonCatalog(false);
  await Promise.all([catalog.load(), catalog.load()]);
  expect(fetcher).toHaveBeenCalledTimes(1);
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
  expect(fetcher).toHaveBeenCalledTimes(1);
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
    vi
      .fn()
      .mockRejectedValueOnce(Error("offline"))
      .mockResolvedValue(new Response(csv)),
  );
  const catalog = createPokemonCatalog(false);
  await expect(catalog.load()).rejects.toThrow("offline");
  await expect(catalog.load()).resolves.toHaveLength(2);
});
