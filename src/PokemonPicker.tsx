import { useEffect, useState } from "react";
import type { PokemonChoice } from "./pokemon";
import { searchPokemon } from "./pokemon";
import { PokemonIcon } from "./PokemonIcon";
export function PokemonPicker({
  value,
  onChange,
}: {
  value: PokemonChoice[];
  onChange: (value: PokemonChoice[]) => void;
}) {
  const [catalog, setCatalog] = useState<PokemonChoice[]>([]),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [slot, setSlot] = useState<number>();
  useEffect(() => {
    let active = true;
    if (!import.meta.env.DEV) {
      setError(
        "このビルドでは画像源を接続していません。文字表示を利用できます",
      );
      return;
    }
    void fetch("/__pokemon/catalog")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data: PokemonChoice[]) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active)
          setError("日本語名一覧を読み込めません。文字表示を利用できます");
      });
    return () => {
      active = false;
    };
  }, []);
  const results = searchPokemon(
    catalog,
    query || value[0]?.name || "ドラパルト",
  );
  const choose = (p: PokemonChoice) => {
    if (value.some((v) => v.id === p.id)) return;
    if (slot !== undefined && slot < value.length)
      onChange(value.map((v, i) => (i === slot ? p : v)));
    else if (value.length < 2) onChange([...value, p]);
    setSlot(undefined);
  };
  return (
    <fieldset className="pokemon-picker">
      <legend>代表ポケモン画像（最大2匹）</legend>
      <p>
        メイン→サブの順で表示します。サブは任意で、同じポケモンは重複して選べません。
      </p>
      <div className="pokemon-selected-list">
        {value.map((p, i) => (
          <div key={p.id} className="selected-pokemon">
            <strong>
              {i === 0 ? "メインポケモン" : "サブポケモン（任意）"}
            </strong>
            <PokemonIcon
              labels={false}
              type={{
                id: String(p.id),
                name: p.name,
                representative_pokemon: [p],
              }}
            />
            <button
              type="button"
              aria-pressed={slot === i}
              onClick={() => setSlot(i)}
            >
              {i === 0 ? "メインを変更" : "サブを変更"}
            </button>
            <button
              type="button"
              disabled={i === 0 && value.length === 2}
              title={
                i === 0 && value.length === 2
                  ? "先にサブを解除してください"
                  : undefined
              }
              onClick={() => {
                onChange(value.filter((_, index) => index !== i));
                setSlot(undefined);
              }}
            >
              {p.name}を解除
            </button>
            {value.length === 2 && i === 1 && (
              <button
                type="button"
                onClick={() => {
                  onChange([value[1], value[0]]);
                  setSlot(undefined);
                }}
              >
                メインとサブを入れ替える
              </button>
            )}
          </div>
        ))}
      </div>
      <p aria-live="polite">
        {slot !== undefined
          ? `${slot === 0 ? "メイン" : "サブ"}を変更するポケモンを検索してください`
          : value.length === 2
            ? "メイン・サブ選択済み。変更する枠を選んでください。"
            : value.length
              ? "サブ（任意）を追加できます。"
              : "メインポケモンを検索してください。"}
      </p>
      {slot !== undefined && (
        <button type="button" onClick={() => setSlot(undefined)}>
          枠の変更をやめる
        </button>
      )}
      <div className="toolbar">
        <button type="button" onClick={() => setSlot(0)}>
          メインポケモンを選ぶ
        </button>
        <button
          type="button"
          disabled={!value.length}
          onClick={() => setSlot(1)}
        >
          サブポケモンを選ぶ（任意）
        </button>
      </div>
      <label>
        日本語名でポケモンを検索
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ドラパルト、ヨノワール、たけるらいこ…"
        />
      </label>
      {error && <p role="note">{error}</p>}
      <div className="pokemon-options">
        {results.map((p) => (
          <button
            type="button"
            key={p.id}
            aria-label={`${p.name}を代表に選ぶ`}
            aria-pressed={value.some((v) => v.id === p.id)}
            disabled={
              value.some((v) => v.id === p.id) ||
              (value.length >= 2 && slot === undefined)
            }
            onClick={() => choose(p)}
          >
            <PokemonIcon
              labels={false}
              type={{
                id: String(p.id),
                name: p.name,
                representative_pokemon: [p],
              }}
            />
          </button>
        ))}
      </div>
      {query && !results.length && !error && (
        <p>一致する日本語名がありません。</p>
      )}
      <small>
        画像：PokeAPI/sprites。画像著作権：The Pokémon
        Company。本人限定LANデモで表示し、外部公開・配布の許諾を確認したものではありません。
      </small>
    </fieldset>
  );
}
