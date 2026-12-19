import { EditorContent } from "@tiptap/react";
import { hasLegacy, studyTemplate } from "../features/studies/editorDocument";
import { Button, Input } from "../../shared/ui/Controls";
import { SelectControl } from "../../shared/ui/Select";

import type { StoredRecord } from "../../application/records/stored-record";
import { pokemonChoices } from "../../application/pokemonRecords";
import "../style.css";

import { selectedType, typeLabel } from "../features/decks/deckViewModel";
import { DeckTypePicker } from "../features/decks/DeckTypeUI";
import { DeckDisplay } from "../features/decks/PokemonIcon";
import { ReviewPanel } from "../features/studies/ReviewPanel";

const scopeLabel: Record<string, string> = {
  private: "自分のみ",
  core: "コア共通",
  practice: "参加者限定",
};
const kindLabel: Record<string, string> = {
  matchup: "対面考察",
  video: "動画研究",
  reflection: "振り返り",
};
const str = (r: StoredRecord | undefined, k: string) => String(r?.[k] ?? "");

import type { AppController } from "../hooks/useAppController";
export function StudyPage({
  model,
}: {
  model: Pick<
    AppController,
    | "list"
    | "shareSnapshot"
    | "saveStudy"
    | "remove"
    | "images"
    | "page"
    | "setPage"
    | "clean"
    | "user"
    | "selected"
    | "setSelected"
    | "usedType"
    | "setUsedType"
    | "opponentType"
    | "setOpponentType"
    | "editorText"
    | "editor"
    | "run"
    | "refresh"
    | "rows"
    | "role"
    | "open"
    | "form"
    | "creationEnvironment"
    | "envSelect"
    | "environmentBadge"
    | "field"
    | "message"
  >;
}) {
  const {
    list,
    shareSnapshot,
    saveStudy,
    remove,
    images,
    page,
    setPage,
    clean,
    user,
    selected,
    setSelected,
    usedType,
    setUsedType,
    opponentType,
    setOpponentType,
    editorText,
    editor,
    run,
    refresh,
    rows,
    role,
    open,
    form,
    creationEnvironment,
    envSelect,
    environmentBadge,
    field,
    message,
  } = model;
  return (
    <>
      <p className="muted">下書きは本人のみ。練習共有版は編集できません。</p>
      <Button onClick={() => setPage("studies")}>座学ライブラリへ戻る</Button>
      {page === "study-detail" && selected && (
        <article>
          <h2>{str(selected, "title")}</h2>
          <p>{environmentBadge(selected)}</p>
          <p>
            {kindLabel[str(selected, "kind")]} ·{" "}
            {scopeLabel[str(selected, "scope")]}
          </p>
          <p>
            {String((selected.metadata as Record<string, unknown>)?.tags ?? "")}
          </p>
          {Boolean((selected.metadata as Record<string, unknown>)?.video) && (
            <p>
              動画URL：
              {String((selected.metadata as Record<string, unknown>).video)}
            </p>
          )}
          <EditorContent editor={editor} aria-label="座学本文" />
          {selected.owner === user && !selected.snapshot && (
            <Button onClick={() => setPage("study-edit", selected.id)}>
              この座学を編集
            </Button>
          )}
        </article>
      )}
      {page === "study-edit" && (
        <form
          data-study-form
          key={selected?.id ?? "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const f = form(e);
            void run(async () => {
              const body = editor!.getJSON();
              const row = await saveStudy(
                {
                  ...(selected?.id
                    ? { id: selected.id, revision: selected.revision }
                    : {}),
                  title: f.title,
                  kind: f.kind,
                  scope: f.scope,
                  environment_id: f.environment_id,
                  body,
                  plain: editor!.state.doc.textBetween(
                    0,
                    editor!.state.doc.content.size,
                    "\n",
                  ),
                  metadata: {
                    ...((selected?.metadata as Record<string, unknown>) ?? {}),
                    unifiedBodyVersion: 1,
                    tags: f.tags,
                    from: typeLabel(usedType),
                    to: typeLabel(opponentType),
                    deckTypeVersion: 1,
                    used_type: usedType
                      ? {
                          id: usedType.id,
                          environment_id: usedType.environment_id ?? null,
                          family: usedType.family,
                          variant: usedType.variant,
                          name: usedType.name,
                          icon: usedType.icon,
                          representative_pokemon: pokemonChoices(usedType),
                          pokemon_id: usedType.pokemon_id ?? null,
                          pokemon_name: usedType.pokemon_name ?? null,
                          pokemon_source: usedType.pokemon_source ?? null,
                        }
                      : null,
                    opponent_type: opponentType
                      ? {
                          id: opponentType.id,
                          environment_id: opponentType.environment_id ?? null,
                          family: opponentType.family,
                          variant: opponentType.variant,
                          name: opponentType.name,
                          icon: opponentType.icon,
                          representative_pokemon: pokemonChoices(opponentType),
                          pokemon_id: opponentType.pokemon_id ?? null,
                          pokemon_name: opponentType.pokemon_name ?? null,
                          pokemon_source: opponentType.pokemon_source ?? null,
                        }
                      : null,
                    status: f.status,
                    video: f.video,
                    matchup: f.matchup,
                  },
                },
                selected,
                Boolean(f.refresh_decks),
              );
              setSelected(row);
              await message();
              clean();
              setPage("study-detail", row.id, true);
            });
          }}
        >
          <fieldset
            disabled={
              Boolean(selected?.snapshot) ||
              Boolean(selected && selected.owner !== user)
            }
          >
            <div className="study-meta">
              {field("title", "タイトル", str(selected, "title"))}
              {envSelect(
                "environment_id",
                str(selected, "environment_id") || creationEnvironment,
              )}
              <label>
                種類
                <SelectControl
                  name="kind"
                  defaultValue={str(selected, "kind") || "matchup"}
                >
                  <option value="matchup">対面考察</option>
                  <option value="video">動画研究</option>
                  <option value="reflection">大会・練習振り返り</option>
                </SelectControl>
              </label>
              <label>
                共有先
                <SelectControl
                  name="scope"
                  defaultValue={str(selected, "scope") || "private"}
                >
                  <option value="private">自分の下書き</option>
                  {["admin", "core"].includes(role) && (
                    <option value="core">コア全員</option>
                  )}
                  {selected?.scope === "practice" && (
                    <option value="practice">練習回共有版</option>
                  )}
                </SelectControl>
              </label>
              <DeckTypePicker
                environments={rows("environments")}
                label="使用デッキ"
                types={rows("deck_types")}
                value={usedType}
                onChange={setUsedType}
              />
              <DeckTypePicker
                environments={rows("environments")}
                label="相手デッキ"
                types={rows("deck_types")}
                value={opponentType}
                onChange={setOpponentType}
              />
              <label>
                タグ（カンマ区切り）
                <Input
                  name="tags"
                  defaultValue={String(
                    (selected?.metadata as Record<string, unknown>)?.tags ?? "",
                  )}
                />
              </label>
              <label>
                検証状態
                <SelectControl
                  name="status"
                  defaultValue={String(
                    (selected?.metadata as Record<string, unknown>)?.status ??
                      "未検証",
                  )}
                >
                  <option>未検証</option>
                  <option>検証中</option>
                  <option>検証済み</option>
                </SelectControl>
              </label>
              <label>
                動画URL（任意）
                <Input
                  name="video"
                  type="url"
                  defaultValue={String(
                    (selected?.metadata as Record<string, unknown>)?.video ??
                      "",
                  )}
                />
              </label>
              <label>
                関連対面考察
                <SelectControl
                  name="matchup"
                  defaultValue={String(
                    (selected?.metadata as Record<string, unknown>)?.matchup ??
                      "",
                  )}
                >
                  <option value="">未指定</option>
                  {rows("documents")
                    .filter(
                      (d) =>
                        d.kind === "matchup" &&
                        d.id !== selected?.id &&
                        d.published !== false,
                    )
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {str(d, "title")}
                      </option>
                    ))}
                </SelectControl>
              </label>
            </div>
            <div className="study-body">
              <h2>本文</h2>
              <p>
                対面の考察やゲーム・視点・ターンも、この本文へ見出しを付けて自由に記録できます。
              </p>
              {selected && hasLegacy(selected) && (
                <p className="notice">
                  旧項目とターン記録を本文末尾へ表示しています。保存時に統合し、元データと既存レビューは保持します。追従できない引用は変更済みとして扱います。
                </p>
              )}
              <div className="toolbar">
                {(["matchup", "video"] as const).map((kind) => (
                  <Button
                    key={kind}
                    type="button"
                    disabled={!editor?.isEmpty}
                    onClick={() => {
                      if (editor?.isEmpty)
                        editor.commands.setContent(studyTemplate(kind));
                    }}
                  >
                    {kind === "matchup" ? "対面" : "動画"}
                    テンプレートを空本文へ挿入
                  </Button>
                ))}
              </div>
              <label>
                本文画像（先に下書きを保存）
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!selected?.id}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file || !selected?.id) return;
                    void run(async () => {
                      if (file.size > 5 * 1024 * 1024)
                        throw Error("画像は5MB以内にしてください");
                      if (
                        !["image/png", "image/jpeg", "image/webp"].includes(
                          file.type,
                        )
                      )
                        throw Error("PNG/JPEG/WebPのみ対応");
                      const path = await images.uploadStudy(selected.id, file);
                      editor?.chain().focus().setImage({ src: path }).run();
                    });
                  }}
                />
              </label>
              <div className="toolbar">
                <Button
                  type="button"
                  onClick={() =>
                    editor?.chain().focus().toggleHeading({ level: 2 }).run()
                  }
                >
                  見出し
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    editor?.chain().focus().toggleBulletList().run()
                  }
                >
                  箇条書き
                </Button>
              </div>
              <EditorContent editor={editor} aria-label="座学本文" />
              <Button type="submit">保存する</Button>
            </div>
          </fieldset>
        </form>
      )}
      {selected && (
        <>
          <section>
            <h2>練習回へスナップショット共有</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = form(e);
                void run(async () => {
                  await shareSnapshot(selected, String(f.practice));
                  await message();
                });
              }}
            >
              <SelectControl name="practice" required>
                {rows("practices").map((p) => (
                  <option key={p.id} value={p.id}>
                    {str(p, "title")}
                  </option>
                ))}
              </SelectControl>
              <p>
                現在保存済みの本文を固定して共有します。個人追記は共有されません。
              </p>
              <Button>この内容を参加者に共有</Button>
            </form>
          </section>
          <section>
            <h2>対面のデッキ種類</h2>
            {[
              [
                "使用デッキ",
                selectedType(
                  selected,
                  "used",
                  rows("deck_types"),
                  rows("decks"),
                ),
              ],
              [
                "相手デッキ",
                selectedType(
                  selected,
                  "opponent",
                  rows("deck_types"),
                  rows("decks"),
                ),
              ],
            ].map(([label, type]) =>
              type && typeof type !== "string" ? (
                <p key={String(label)}>
                  <DeckDisplay
                    type={type}
                    label={String(label)}
                    environments={rows("environments")}
                  />
                </p>
              ) : null,
            )}
            {rows("documents")
              .filter(
                (d) =>
                  d.id ===
                    (selected.metadata as Record<string, unknown>)?.matchup &&
                  d.published !== false,
              )
              .map((d) => (
                <Button key={d.id} onClick={() => open(d, true)}>
                  {str(d, "title")}を開く
                </Button>
              ))}
          </section>
          {rows("legacy_archives")
            .filter((a) => a.document_id === selected.id)
            .map((a) => (
              <section key={String(a.document_id)}>
                <p>
                  統合前の本文・旧項目・ターン記録は本人専用で保管されています。共有には含みません。
                </p>
                <Button
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(a, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = "study-before-unification.json";
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  統合前の原データを保存
                </Button>
              </section>
            ))}
          <ReviewPanel
            document={selected}
            threads={rows("threads")}
            comments={rows("comments")}
            user={user}
            refresh={message}
            run={run}
            bodyText={editorText}
            bodyQuote={() => {
              const selection = editor?.state.selection;
              return selection
                ? (editor?.state.doc.textBetween(
                    selection.from,
                    selection.to,
                    "\n",
                  ) ?? "")
                : "";
            }}
          />
          {selected.owner === user && !selected.snapshot && (
            <section>
              <h2>資料の管理</h2>
              <Button
                onClick={() =>
                  void run(async () => {
                    const id = await shareSnapshot(selected, null);
                    await refresh();
                    const copies = await list("documents");
                    open(copies.find((d) => d.id === id));
                  })
                }
              >
                新環境用の下書きに複製
              </Button>
              <p>削除しても共有済みの固定版は残ります。</p>
              <label>
                <Input type="checkbox" id="delete-document-confirm" />
                この元資料を削除する
              </label>
              <Button
                onClick={() =>
                  void run(async () => {
                    if (
                      !(
                        document.getElementById(
                          "delete-document-confirm",
                        ) as HTMLInputElement
                      ).checked
                    )
                      throw Error("削除確認にチェックしてください");
                    await images.removeStudyImages(selected.id);
                    await remove("documents", selected.id);
                    setSelected(undefined);
                    setPage("studies");
                    await message();
                  })
                }
              >
                元資料を削除
              </Button>
            </section>
          )}
        </>
      )}
    </>
  );
}
