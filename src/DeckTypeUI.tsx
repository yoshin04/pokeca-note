import { SelectControl } from "./SelectControl";
import { useLayoutEffect, useState } from "react";
import type { Row } from "./domain";
import { DeckDisplay } from "./PokemonIcon";
import { PokemonPicker } from "./PokemonPicker";
import { pokemonFields, pokemonChoices } from "./pokemon";
import type { PokemonChoice } from "./pokemon";
import { typeLabel } from "./deckTypes";
export function DeckTypePicker({
  label,
  types,
  value,
  onChange,
}: {
  label: string;
  types: Row[];
  value?: Row;
  onChange: (type: Row | undefined) => void;
}) {
  const [query, setQuery] = useState("");
  const candidates = types.filter((t) =>
    `${t.name} ${typeLabel(t)} ${t.pokemon_name ?? ""}`.includes(query),
  );
  const shown = value
    ? [value, ...candidates.filter((t) => t.id !== value.id)]
    : candidates;
  return (
    <div className="type-picker">
      <label>
        {label}を検索
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ドラパルト、ボム…"
        />
      </label>
      <label>
        {label}
        <SelectControl
          value={value?.id ?? ""}
          onChange={(e) => onChange(shown.find((t) => t.id === e.target.value))}
        >
          <option value="">未指定</option>
          {[...new Set(shown.map((t) => String(t.family)))].map((family) => (
            <optgroup key={family} label={family}>
              {shown
                .filter((t) => t.family === family)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {String(t.icon)} {String(t.name)}
                    {t.variant ? `（${String(t.family)}）` : ""}
                  </option>
                ))}
            </optgroup>
          ))}
        </SelectControl>
      </label>
      <details>
        <summary>画像を見て種類を選ぶ</summary>
        <div className="type-image-choices">
          {candidates.slice(0, 6).map((type) => (
            <button
              type="button"
              key={type.id}
              aria-label={`${label}に${String(type.name)}を選択`}
              aria-pressed={value?.id === type.id}
              onClick={() => onChange(type)}
            >
              <DeckDisplay type={type} />
            </button>
          ))}
        </div>
      </details>
      {value && <DeckDisplay type={value} />}
    </div>
  );
}
export function DeckTypeMaster({
  query,
  onQuery,
  mode,
  editingId,
  onEdit,
  onList,
  types,
  user,
  role,
  onSave,
  run,
}: {
  query: string;
  onQuery: (value: string) => void;
  mode: "list" | "form";
  editingId?: string;
  onEdit: (id?: string) => void;
  onList: () => void;
  types: Row[];
  user: string;
  role: string;
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const editing = types.find((t) => t.id === editingId);
  const [icon, setIcon] = useState("◈"),
    [pokemon, setPokemon] = useState<PokemonChoice[]>([]);
  const edit = (type?: Row) => {
    setPokemon(type ? pokemonChoices(type) : []);
    setIcon(String(type?.icon ?? "◈"));
  };
  useLayoutEffect(() => {
    edit(types.find((t) => t.id === editingId));
  }, [editingId, mode]);
  return (
    <div className="type-master">
      {mode === "list" ? (
        <button onClick={() => onEdit()}>＋ デッキ種類を登録</button>
      ) : (
        <button onClick={onList}>デッキ種類一覧へ戻る</button>
      )}
      {mode === "form" && (
        <form
          key={editing?.id ?? "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              await onSave(
                {
                  ...f,
                  name: String(f.variant || f.family),
                  icon,
                  ...pokemonFields(pokemon),
                },
                editing?.id,
              );
            });
          }}
        >
          <h2>{editing ? "デッキ種類を編集" : "デッキ種類を登録"}</h2>
          <p>
            カードや構築版は不要です。座学の使用デッキ・相手デッキとして選ぶ種類を登録します。
          </p>
          <label>
            デッキ系統
            <input
              name="family"
              defaultValue={String(editing?.family ?? "")}
              list="deck-family-list"
              placeholder="ドラパルト、タケルライコ…"
              required
            />
          </label>
          <datalist id="deck-family-list">
            {[...new Set(types.map((t) => String(t.family)))].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </datalist>
          <label>
            型の名前（任意）
            <input
              name="variant"
              defaultValue={String(editing?.variant ?? "")}
              placeholder="ボムドラパ、バシャドラパ…"
            />
          </label>
          <fieldset>
            <legend>読み込み失敗時の文字アイコン</legend>
            <div className="icon-choices">
              {[
                "◈",
                "ド",
                "ラ",
                "草",
                "炎",
                "水",
                "雷",
                "超",
                "闘",
                "悪",
                "鋼",
                "無",
              ].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={`アイコン${value}`}
                  aria-pressed={icon === value}
                  onClick={() => setIcon(value)}
                >
                  {value}
                </button>
              ))}
            </div>
            <label>
              アイコン文字
              <input
                value={icon}
                maxLength={8}
                onChange={(e) => setIcon(e.target.value)}
                required
              />
            </label>
          </fieldset>
          <PokemonPicker
            key={editing?.id ?? "new"}
            value={pokemon}
            onChange={setPokemon}
          />
          <button>デッキ種類を保存</button>
          {editing && (
            <button type="button" onClick={() => onEdit()}>
              新しく登録する
            </button>
          )}
        </form>
      )}
      {mode === "list" && (
        <div>
          <label>
            デッキ種類を名称検索
            <input value={query} onChange={(e) => onQuery(e.target.value)} />
          </label>
          <p>
            {
              types.filter((t) =>
                `${t.family} ${t.variant} ${t.name}`.includes(query),
              ).length
            }
            件のデッキ種類
          </p>
          <div className="type-grid">
            {types
              .filter((t) =>
                `${t.family} ${t.variant} ${t.name}`.includes(query),
              )
              .map((t) => (
                <article key={t.id}>
                  <h3 aria-label={String(t.name)}>
                    <DeckDisplay type={t} />
                  </h3>
                  <small>{t.owner ? "自分の登録" : "共通の初期種類"}</small>
                  {(t.owner === user || (!t.owner && role === "admin")) && (
                    <button onClick={() => onEdit(t.id)}>
                      この種類・型を編集
                    </button>
                  )}
                </article>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
