import type { PokemonCatalog } from "../application/ports";
import type { PokemonChoice } from "../domain/decks/representative-pokemon";
import { validPokemonId } from "../domain/decks/representative-pokemon";
import { localSpritePath, remoteSpriteURL } from "./spriteSource";
export const NAMES_REVISION = "b5b860c21d16c158c53cf5a26bc576fac17ea1e9";
export const SPECIES_NAMES_URL = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${NAMES_REVISION}/data/v2/csv/pokemon_species_names.csv`;
export const CATALOG_URLS = [
  "pokemon_species_names",
  "pokemon",
  "pokemon_forms",
  "pokemon_form_names",
].map(
  (file) =>
    `https://raw.githubusercontent.com/PokeAPI/pokeapi/${NAMES_REVISION}/data/v2/csv/${file}.csv`,
);
const cacheKey = `pokeca-pokemon-names-mega-v3-${NAMES_REVISION}`;
const maxAge = 7 * 24 * 60 * 60 * 1000;

/** Only the public species names needed by this adapter; never a member-data cache. */
function parseCSV(text: string): string[][] {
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
  return records;
}
function table(text: string, columns: string[]): string[][] {
  const records = parseCSV(text);
  const header = records.shift();
  if (!header || columns.some((name, index) => header[index] !== name))
    throw Error("Invalid catalog header");
  return records;
}
export function parseSpeciesNames(text: string): PokemonChoice[] {
  const records = table(text, [
    "pokemon_species_id",
    "local_language_id",
    "name",
  ]);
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
/** Mega forms use the linked Pokemon variety ID, never the form ID or species ID. */
export function parsePublicCatalog(texts: string[]): PokemonChoice[] {
  const species = parseSpeciesNames(texts[0]);
  const pokemon = new Map(
    table(texts[1], ["id", "identifier", "species_id"]).map(
      ([id, identifier, speciesId]) => [
        id,
        { identifier, speciesId: Number(speciesId) },
      ],
    ),
  );
  const forms = table(texts[2], [
    "id",
    "identifier",
    "form_identifier",
    "pokemon_id",
    "introduced_in_version_group_id",
    "is_default",
    "is_battle_only",
    "is_mega",
  ]);
  const names = new Map(
    table(texts[3], [
      "pokemon_form_id",
      "local_language_id",
      "form_name",
      "pokemon_name",
    ])
      .filter((row) => row[1] === "1")
      .map((row) => [row[0], row[3] || row[2]]),
  );
  const bySpecies = new Map(species.map((row) => [row.id, row]));
  const baseForms = new Map(
    forms
      .filter((row) => row[7] !== "1")
      .map((row) => [row[1], names.get(row[0])]),
  );
  const megas = forms
    .filter((row) => row[7] === "1")
    .map((row) => {
      const id = Number(row[3]),
        variety = pokemon.get(row[3]),
        name = names.get(row[0])?.normalize("NFKC");
      if (
        !validPokemonId(id) ||
        !variety ||
        !bySpecies.has(variety.speciesId) ||
        !name ||
        name.length > 100
      )
        throw Error("Invalid mega form relationship/name");
      return {
        id,
        name,
        english: variety.identifier,
        base: baseForms.get(row[1].replace(/-mega(?:-[xyz])?$/, "")),
      };
    });
  const seen = new Set(species.map((row) => row.id));
  const result = [
    ...species,
    ...megas.map((row) => {
      if (seen.has(row.id)) throw Error("Duplicate catalog identity");
      seen.add(row.id);
      // Upstream repeats some Japanese mega names for gender/color/posture varieties.
      const duplicateName =
        megas.filter((other) => other.name === row.name).length > 1;
      const name = duplicateName
        ? `${row.name}（${row.base || row.english}）`
        : row.name;
      if (name.length > 100) throw Error("Catalog name too long");
      return { id: row.id, name, english: row.english };
    }),
  ];
  if (!megas.length) throw Error("Missing mega forms");
  return result;
}
function cachedNames(): { at: number; rows: PokemonChoice[] } | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(cacheKey) ?? "null");
    if (
      !stored ||
      stored.schema !== 3 ||
      stored.revision !== NAMES_REVISION ||
      !(stored.megaCount > 0) ||
      !Number.isFinite(stored.at) ||
      !Array.isArray(stored.rows) ||
      stored.rows.length > 20000 ||
      !stored.rows.length ||
      stored.megaCount !==
        stored.rows?.filter((row: PokemonChoice) =>
          row.english?.includes("-mega"),
        ).length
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
            try {
              const response = await fetch("/__pokemon/catalog");
              if (response.ok) {
                const rows = (await response.json()) as PokemonChoice[];
                // Species-only development caches must not hide the public mega catalog.
                if (rows.some((row) => row.english?.includes("-mega")))
                  return rows;
              }
            } catch {
              /* An optional development cache does not prevent public loading. */
            }
          }
          const saved = cachedNames();
          if (saved && Date.now() - saved.at < maxAge) return saved.rows;
          try {
            const texts = await Promise.all(
              CATALOG_URLS.map(async (url) => {
                const response = await fetch(url, {
                  credentials: "omit",
                  referrerPolicy: "no-referrer",
                  redirect: "error",
                  cache: "force-cache",
                  signal: AbortSignal.timeout(10000),
                });
                if (!response.ok) throw Error("Catalog unavailable");
                return response.text();
              }),
            );
            const rows = parsePublicCatalog(texts);
            try {
              localStorage.setItem(
                cacheKey,
                JSON.stringify({
                  schema: 3,
                  revision: NAMES_REVISION,
                  at: Date.now(),
                  megaCount: rows.filter((row) =>
                    row.english?.includes("-mega"),
                  ).length,
                  rows,
                }),
              );
            } catch {
              /* Cache is optional; storage denial must not disable selection. */
            }
            return rows;
          } catch (error) {
            if (saved) return saved.rows;
            throw error;
          }
        })().finally(() => {
          pending = undefined;
        });
      return pending;
    },
    spritePath(id) {
      return local && !(typeof id === "number" && id >= 10000)
        ? localSpritePath(id)
        : validPokemonId(id)
          ? remoteSpriteURL(id)
          : undefined;
    },
  };
}
