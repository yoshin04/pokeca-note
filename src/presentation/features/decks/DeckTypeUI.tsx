import { useLayoutEffect, useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import type { PokemonChoice } from "../../../domain/decks/representative-pokemon";
import {
  pokemonChoices,
  pokemonFields,
} from "../../../application/pokemonRecords";
import { Form, Button, Input, Disclosure } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import { DeckDisplay } from "./PokemonIcon";
import { DeckEnvironmentChoice } from "./DeckEnvironmentChoice";
import { EnvironmentSummary } from "../environments/EnvironmentSummary";
import { PokemonPicker } from "./PokemonPicker";
export function DeckTypePicker({
  environments,
  label,
  types,
  value,
  onChange,
}: {
  environments: StoredRecord[];
  label: string;
  types: StoredRecord[];
  value?: StoredRecord;
  onChange: (type: StoredRecord | undefined) => void;
}) {
  const shown = value
    ? [value, ...types.filter((type) => type.id !== value.id)]
    : types;
  return (
    <div className="type-picker">
      <label>
        {label}
        <SelectControl
          searchable
          renderOption={(id) => {
            const type = shown.find((type) => type.id === id);
            return type ? (
              <DeckDisplay type={type} environments={environments} />
            ) : (
              "未指定"
            );
          }}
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
      {value && <DeckDisplay type={value} environments={environments} />}
    </div>
  );
}
export function DeckTypeMaster({
  environments,
  current,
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
  onDirty,
  run,
}: {
  environments: StoredRecord[];
  current: string;
  query: string;
  onQuery: (value: string) => void;
  mode: "list" | "form";
  editingId?: string;
  onEdit: (id?: string) => void;
  onList: () => void;
  types: StoredRecord[];
  user: string;
  role: string;
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDirty: () => void;
  run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const editing = types.find((t) => t.id === editingId);
  const [icon, setIcon] = useState("◈"),
    [pokemon, setPokemon] = useState<PokemonChoice[]>([]);
  const edit = (type?: StoredRecord) => {
    setPokemon(type ? pokemonChoices(type) : []);
    setIcon(String(type?.icon ?? "◈"));
  };
  useLayoutEffect(() => {
    edit(types.find((t) => t.id === editingId));
  }, [editingId, mode]);
  return (
    <div className="type-master">
      {mode === "form" && (
        <Button onClick={onList}>デッキ種類一覧へ戻る</Button>
      )}
      {mode === "form" && (
        <Form
          className="deck-type-form"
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
          <div className="deck-type-editor">
            <div className="deck-type-basics">
              <h2>基本情報</h2>
              <p className="muted">
                カードや構築版は不要です。座学の使用デッキ・相手デッキとして選ぶ種類を登録します。
              </p>
              <label>
                デッキ系統
                <Input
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
                <Input
                  name="variant"
                  defaultValue={String(editing?.variant ?? "")}
                  placeholder="ボムドラパ、バシャドラパ…"
                />
              </label>
              <DeckEnvironmentChoice
                key={editing?.id ?? "new-environment"}
                environments={environments}
                initial={String(
                  editing ? (editing.environment_id ?? "") : current,
                )}
                current={current}
                onDirty={onDirty}
              />
              <Disclosure className="deck-icon-tools">
                <summary>文字アイコンを変更</summary>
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
                      <Button
                        type="button"
                        key={value}
                        aria-label={`アイコン${value}`}
                        aria-pressed={icon === value}
                        onClick={() => setIcon(value)}
                      >
                        {value}
                      </Button>
                    ))}
                  </div>
                  <label>
                    アイコン文字
                    <Input
                      value={icon}
                      maxLength={8}
                      onChange={(e) => setIcon(e.target.value)}
                      required
                    />
                  </label>
                </fieldset>
              </Disclosure>
            </div>
            <div className="deck-type-preview">
              <PokemonPicker
                key={editing?.id ?? "new"}
                value={pokemon}
                onChange={(next) => {
                  setPokemon(next);
                  onDirty();
                }}
              />
            </div>
          </div>
          <div className="form-actions">
            <Button type="submit" variant="primary">
              デッキ種類を保存
            </Button>
            {editing && (
              <Button type="button" onClick={() => onEdit()}>
                新しく登録する
              </Button>
            )}
          </div>
        </Form>
      )}
      {mode === "list" && (
        <div>
          <div className="section-toolbar deck-search-toolbar">
            <label>
              デッキ種類を名称検索
              <Input value={query} onChange={(e) => onQuery(e.target.value)} />
            </label>
            <p>
              {
                types.filter((t) =>
                  `${t.family} ${t.variant} ${t.name}`.includes(query),
                ).length
              }
              件のデッキ種類
            </p>
          </div>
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
                  <EnvironmentSummary
                    environment={environments.find(
                      (e) => e.id === t.environment_id,
                    )}
                  />
                  <small>{t.owner ? "自分の登録" : "共通の初期種類"}</small>
                  {(t.owner === user || (!t.owner && role === "admin")) && (
                    <Button onClick={() => onEdit(t.id)}>
                      この種類・型を編集
                    </Button>
                  )}
                </article>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
