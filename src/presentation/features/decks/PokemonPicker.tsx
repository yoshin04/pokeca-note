import { useEffect, useRef, useState } from "react";
import type { PokemonChoice } from "../../../domain/decks/representative-pokemon";
import {
  normalizePokemonSearch,
  pokemonSearchText,
  searchPokemon,
} from "./pokemonViewModel";
import { Button, Input } from "../../../shared/ui/Controls";
import { useServices } from "../../ServicesContext";
import { PokemonIcon } from "./PokemonIcon";
import { SelectionSheet } from "../../../shared/ui/SelectionSheet";
export function PokemonPicker({
  value,
  onChange,
}: {
  value: PokemonChoice[];
  onChange: (value: PokemonChoice[]) => void;
}) {
  const { pokemonCatalog } = useServices();
  const composing = useRef(false);
  const [catalog, setCatalog] = useState<PokemonChoice[]>([]),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [attempt, setAttempt] = useState(0),
    [slot, setSlot] = useState<number>(),
    [pickerOpen, setPickerOpen] = useState(false);
  const openSlot = (index: number) => {
    setSlot(index);
    setPickerOpen(true);
  };
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void pokemonCatalog
      .load()
      .then((data: PokemonChoice[]) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active)
          setError(
            "ポケモン一覧に接続できません。通信状態を確認して再試行してください。登録済みの名前は引き続き表示します。",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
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
    setPickerOpen(false);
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
            <Button
              type="button"
              aria-pressed={slot === i}
              data-selection-trigger
              onClick={() => openSlot(i)}
            >
              {i === 0 ? "メインを変更" : "サブを変更"}
            </Button>
            <Button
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
            </Button>
            {value.length === 2 && i === 1 && (
              <Button
                type="button"
                onClick={() => {
                  onChange([value[1], value[0]]);
                  setSlot(undefined);
                }}
              >
                メインとサブを入れ替える
              </Button>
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
        <Button type="button" onClick={() => setSlot(undefined)}>
          枠の変更をやめる
        </Button>
      )}
      <div className="toolbar">
        <Button
          type="button"
          data-selection-trigger
          onClick={() => openSlot(0)}
        >
          メインポケモンを選ぶ
        </Button>
        <Button
          type="button"
          disabled={!value.length}
          data-selection-trigger
          onClick={() => openSlot(1)}
        >
          サブポケモンを選ぶ（任意）
        </Button>
      </div>
      <label>
        日本語名でポケモンを検索
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ドラパルト、メガリザードンX…"
          enterKeyHint="done"
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.nativeEvent.keyCode === 229) {
              event.stopPropagation();
              if (
                !composing.current &&
                !event.nativeEvent.isComposing &&
                event.nativeEvent.keyCode !== 229
              )
                event.preventDefault();
            }
          }}
        />
      </label>
      {error && <p role="note">{error}</p>}
      {loading && <p role="status">ポケモン一覧を読み込んでいます…</p>}
      {error && (
        <Button
          type="button"
          data-selection-trigger
          onClick={() => setAttempt(attempt + 1)}
        >
          ポケモン一覧を再取得
        </Button>
      )}
      {pickerOpen && (
        <SelectionSheet
          label={slot === 1 ? "サブポケモン" : "メインポケモン"}
          value={String(value[slot ?? 0]?.id ?? "")}
          searchable
          initialQuery={query}
          matchesSearch={(option, text) =>
            normalizePokemonSearch(text)
              .split(/\s+/)
              .filter(Boolean)
              .every((term) => option.searchText?.includes(term))
          }
          options={catalog.map((pokemon) => ({
            value: String(pokemon.id),
            label: pokemon.name,
            searchText: pokemonSearchText(pokemon),
            disabled: value.some(
              (choice, index) => choice.id === pokemon.id && index !== slot,
            ),
          }))}
          emptyMessage={
            (loading ? "ポケモン一覧を読み込んでいます…" : error) ||
            "一致するポケモンがありません。検索語を変えてください。"
          }
          renderOption={(option) => {
            const pokemon = catalog.find(
              (pokemon) => String(pokemon.id) === option.value,
            )!;
            return (
              <span className="pokemon-selection-choice">
                <PokemonIcon
                  labels={false}
                  type={{ id: option.value, representative_pokemon: [pokemon] }}
                />
                <strong>{pokemon.name}</strong>
              </span>
            );
          }}
          onClose={() => {
            setPickerOpen(false);
            setSlot(undefined);
          }}
          onSelect={(id) => {
            if (String(value[slot ?? 0]?.id) === id) {
              setPickerOpen(false);
              setSlot(undefined);
              return;
            }
            const pokemon = catalog.find(
              (pokemon) => String(pokemon.id) === id,
            );
            if (pokemon) choose(pokemon);
          }}
        />
      )}
      <div className="pokemon-options">
        {results.slice(0, 12).map((p) => (
          <Button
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
          </Button>
        ))}
      </div>
      {results.length > 12 && (
        <Button
          type="button"
          onClick={() => {
            setSlot(value.length < 2 ? value.length : 0);
            setPickerOpen(true);
          }}
        >
          一致する全{results.length}件から選ぶ
        </Button>
      )}
      <p>
        「メガ」「メガシンカ」「メガ進化」や、通常の名前からメガも検索できます。
      </p>
      {query && !results.length && !error && (
        <p>一致する日本語名がありません。</p>
      )}
      <small>
        データ：
        <a href="https://pokeapi.co/" target="_blank" rel="noreferrer">
          PokéAPI
        </a>
        。 画像：
        <a href="https://pokeapi.co/sprites" target="_blank" rel="noreferrer">
          PokeAPI/sprites
        </a>
        （© The Pokémon Company）。
        名前と画像は外部配信元から取得します。画像が読み込めない場合も名前を表示します。
      </small>
    </fieldset>
  );
}
