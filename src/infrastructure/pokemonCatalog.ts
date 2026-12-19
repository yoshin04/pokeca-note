import type { PokemonCatalog } from "../application/ports";
import type { PokemonChoice } from "../domain/decks/representative-pokemon";
import { validPokemonId } from "../domain/decks/representative-pokemon";
import { localSpritePath, remoteSpriteURL } from "./spriteSource";
export const NAMES_REVISION = "8ad646541e6b13fd4a51734ea7444bfd4da224be";
export const SPECIES_NAMES_URL = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${NAMES_REVISION}/data/v2/csv/pokemon_species_names.csv`;
const cacheKey = `pokeca-pokemon-names-${NAMES_REVISION}`;
const maxAge = 7 * 24 * 60 * 60 * 1000;

/** Only the public species names needed by this adapter; never a member-data cache. */
export function parseSpeciesNames(text: string): PokemonChoice[] {
  if (text.length > 2_000_000) throw Error("Catalog too large");
  const records: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let index = 0; index <= text.length; index++) {
    const char = text[index] ?? "\n";
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index++;
      } else quoted = !quoted;
    } else if (!quoted && (char === "," || char === "\n")) {
      row.push(field.replace(/\r$/, ""));
      field = "";
      if (char === "\n") {
        if (row.some(Boolean)) records.push(row);
        row = [];
      }
    } else field += char;
  }
  if (quoted || records.length > 40000) throw Error("Invalid catalog CSV");
  const header = records.shift();
  if (
    !header ||
    header[0] !== "pokemon_species_id" ||
    header[1] !== "local_language_id" ||
    header[2] !== "name"
  )
    throw Error("Invalid catalog header");
  const names = new Map<number, Partial<PokemonChoice>>();
  for (const [rawId, language, name] of records) {
    if (!["1", "9"].includes(language)) continue;
    const id = Number(rawId);
    if (!validPokemonId(id) || !name?.trim() || name.length > 100)
      throw Error("Invalid catalog name");
    const entry = names.get(id) ?? { id };
    if (language === "1") entry.name = name.trim();
    else entry.english = name.trim();
    names.set(id, entry);
  }
  const catalog = Array.from(names.values())
    .filter((entry): entry is PokemonChoice => Boolean(entry.name))
    .sort((a, b) => a.id - b.id);
  if (!catalog.length) throw Error("Empty catalog");
  return catalog;
}
function cachedNames(): { at: number; rows: PokemonChoice[] } | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(cacheKey) ?? "null");
    if (
      !stored ||
      !Number.isFinite(stored.at) ||
      !Array.isArray(stored.rows) ||
      stored.rows.length > 20000 ||
      !stored.rows.length
    )
      return;
    if (
      !stored.rows.every(
        (row: PokemonChoice) =>
          validPokemonId(row.id) &&
          typeof row.name === "string" &&
          row.name.length > 0 &&
          row.name.length <= 100 &&
          (row.english === undefined ||
            (typeof row.english === "string" && row.english.length <= 100)),
      )
    )
      return;
    return {
      at: stored.at,
      rows: stored.rows.map((row: PokemonChoice) => ({
        id: row.id,
        name: row.name,
        ...(row.english ? { english: row.english } : {}),
      })),
    };
  } catch {
    return;
  }
}
export function createPokemonCatalog(local = false): PokemonCatalog {
  let pending: Promise<PokemonChoice[]> | undefined;
  return {
    load() {
      if (!pending)
        pending = (async () => {
          if (local) {
            const response = await fetch("/__pokemon/catalog");
            if (!response.ok) throw Error("Local catalog unavailable");
            return response.json() as Promise<PokemonChoice[]>;
          }
          const saved = cachedNames();
          if (saved && Date.now() - saved.at < maxAge) return saved.rows;
          try {
            const response = await fetch(SPECIES_NAMES_URL, {
              credentials: "omit",
              referrerPolicy: "no-referrer",
              redirect: "error",
              cache: "force-cache",
              signal: AbortSignal.timeout(10000),
            });
            if (!response.ok) throw Error("Catalog unavailable");
            const rows = parseSpeciesNames(await response.text());
            try {
              localStorage.setItem(
                cacheKey,
                JSON.stringify({ at: Date.now(), rows }),
              );
            } catch {
              /* Cache is optional; storage denial must not disable selection. */
            }
            return rows;
          } catch (error) {
            if (saved) return saved.rows;
            throw error;
          }
        })().catch((error) => {
          pending = undefined;
          throw error;
        });
      return pending;
    },
    spritePath(id) {
      return local
        ? localSpritePath(id)
        : validPokemonId(id)
          ? remoteSpriteURL(id)
          : undefined;
    },
  };
}
