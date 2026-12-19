import type { StoredRecord } from "../application/records/stored-record";
export const typeSeeds: StoredRecord[] = [
  ["1", "ドラパルト", "", "ドラパルト", "ド"],
  ["2", "ドラパルト", "ボムドラパ", "ボムドラパ", "ド"],
  ["3", "ドラパルト", "バシャドラパ", "バシャドラパ", "ド"],
  ["4", "ドラパルト", "クラハンドラパ", "クラハンドラパ", "ド"],
  ["5", "タケルライコ", "", "タケルライコ", "ラ"],
].map(([id, family, variant, name, icon]) => ({
  id: `60000000-0000-0000-0000-${id.padStart(12, "0")}`,
  owner: null,
  family,
  variant,
  name,
  icon,
  pokemon_id: id === "3" ? 257 : id === "5" ? 1021 : 887,
  pokemon_name:
    id === "3" ? "バシャーモ" : id === "5" ? "タケルライコ" : "ドラパルト",
  pokemon_source: "pokeapi-sprites",
  representative_pokemon:
    id === "2"
      ? [
          { id: 887, name: "ドラパルト" },
          { id: 477, name: "ヨノワール" },
        ]
      : [
          {
            id: id === "3" ? 257 : id === "5" ? 1021 : 887,
            name:
              id === "3"
                ? "バシャーモ"
                : id === "5"
                  ? "タケルライコ"
                  : "ドラパルト",
          },
        ],
}));
