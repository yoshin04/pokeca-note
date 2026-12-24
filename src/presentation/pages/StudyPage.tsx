import { useEffect, useRef, useState } from "react";
import { useServices } from "../ServicesContext";
import { userMessage } from "../violationMessages";
import { EditorContent, useEditorState } from "@tiptap/react";
import { hasLegacy, studyTemplate } from "../features/studies/editorDocument";
import { Form, Button, Input } from "../../shared/ui/Controls";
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
type StudyModel = Pick<
  AppController,
  | "list"
  | "shareSnapshot"
  | "deleteStudy"
  | "saveStudy"
  | "rpc"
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
  | "pending"
  | "setError"
  | "markDirty"
  | "error"
>;
export function StudyPage({ model }: { model: StudyModel }) {
  const { drafts } = useServices();
  const [loaded, setLoaded] = useState(model.page !== "study-edit");
  const [recovered, setRecovered] = useState<Record<string, unknown>>();
  const [warning, setWarning] = useState("");
  useEffect(() => {
    if (model.page !== "study-edit") return;
    let active = true;
    const recover = async () => {
      let draft = await drafts.read(
        `${model.user}/${model.selected?.id ?? "new"}`,
      );
      if (!draft && model.selected?.id) {
        const pending = await drafts.read(`${model.user}/new`);
        if (pending?.id === model.selected.id) draft = pending;
      } else if (!model.selected?.id && draft?.id) {
        draft = (await drafts.read(`${model.user}/${draft.id}`)) ?? draft;
      }
      return draft;
    };
    void recover()
      .then((draft) => {
        if (active) setRecovered(draft);
      })
      .catch(() => {
        if (active)
          setWarning(
            "端末の下書きを取得できません。保存済みの内容を表示します。",
          );
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (!loaded) return <p aria-live="polite">端末の下書きを確認しています…</p>;
  return (
    <>
      {warning && <p role="alert">{warning}</p>}
      <StudyContent model={model} recovered={recovered} />
    </>
  );
}
function StudyContent({
  model,
  recovered,
}: {
  model: StudyModel;
  recovered?: Record<string, unknown>;
}) {
  const {
    list,
    shareSnapshot,
    deleteStudy,
    saveStudy,
    rpc,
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
    pending,
    setError,
    markDirty,
  } = model;
  const toolbar = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading: editor?.isActive("heading", { level: 2 }) ?? false,
      bulletList: editor?.isActive("bulletList") ?? false,
    }),
  });
  const { drafts, localId } = useServices();
  const draftKey = `${user}/${selected?.id ?? "new"}`;
  const fields = (recovered?.fields ?? {}) as Record<string, string>;
  const [draftWarning, setDraftWarning] = useState("");
  const [attachmentStatus, setAttachmentStatus] = useState("");
  const [reading, setReading] = useState(false);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [draftId] = useState(() =>
    String(recovered?.id ?? selected?.id ?? localId()),
  );
  const request = useRef(
    recovered?.request as { fingerprint: string; id: string } | undefined,
  );
  const lastFields = useRef(fields);
  const formRef = useRef<HTMLFormElement>(null);
  const ready = useRef(false);
  const saving = useRef(false);
  const readers = useRef(new Set<FileReader>());
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    const pendingReaders = readers.current;
    return () => {
      active.current = false;
      for (const reader of pendingReaders) reader.abort();
      pendingReaders.clear();
    };
  }, []);
  const clearDraft = async () => {
    await drafts.clear(draftKey);
    const newDraft = await drafts.read(`${user}/new`);
    if (newDraft?.id === draftId) await drafts.clear(`${user}/new`);
    if (draftKey !== `${user}/${draftId}`)
      await drafts.clear(`${user}/${draftId}`);
  };
  const persist = async () => {
    if (!ready.current || !formRef.current || !editor || page !== "study-edit")
      return;
    try {
      lastFields.current = {
        ...lastFields.current,
        ...Object.fromEntries(
          [...new FormData(formRef.current)].filter(
            ([, value]) => typeof value === "string",
          ),
        ),
      } as Record<string, string>;
      await drafts.write(draftKey, {
        id: draftId,
        request: request.current,
        fields: lastFields.current,
        body: editor.getJSON(),
        usedType,
        opponentType,
      });
      setDraftWarning("");
    } catch {
      setDraftWarning(
        "端末内の下書きを保存できません。入力は画面に残っています。この画面を閉じずに保存してください。",
      );
    }
  };
  useEffect(() => {
    if (page === "study-edit")
      editor?.setEditable(
        !pending &&
          !reading &&
          !selected?.snapshot &&
          (!selected || selected.owner === user),
      );
  }, [editor, page, pending, reading, selected, user]);
  useEffect(() => {
    if (page !== "study-edit" || !editor) return;
    // The controller loads the server version first; restore the device draft afterward.
    const frame = requestAnimationFrame(() => {
      if (recovered?.body) {
        editor.commands.setContent(
          recovered.body as Parameters<typeof editor.commands.setContent>[0],
        );
        setUsedType(recovered.usedType as StoredRecord | undefined);
        setOpponentType(recovered.opponentType as StoredRecord | undefined);
        markDirty();
        setDraftWarning(
          "この端末の未保存の入力を復元しました。保存内容を確認してください。",
        );
      }
      ready.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [editor]);
  useEffect(() => {
    if (!editor || page !== "study-edit") return;
    const update = () => {
      persist();
    };
    editor.on("update", update);
    return () => {
      editor.off("update", update);
    };
  });
  useEffect(() => {
    persist();
  }, [usedType, opponentType]);
  const value = (name: string, fallback: string) => fields[name] ?? fallback;
  return (
    <>
      <p className="muted">
        原本の編集は所有者のみ。明示共有した練習の参加者は最新の保存内容を閲覧できます。旧共有資料は固定版です。
      </p>
      <Button onClick={() => setPage("studies")}>座学ライブラリへ戻る</Button>
      {page === "study-detail" && selected && (
        <article>
          <h2>{str(selected, "title")}</h2>
          <p>{environmentBadge(selected)}</p>
          <p>
            {kindLabel[str(selected, "kind")]} ·{" "}
            {scopeLabel[str(selected, "scope")]}
            {rows("practice_studies").some((r) => r.document_id === selected.id)
              ? " · 練習へ明示共有あり"
              : ""}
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
        <Form
          ref={formRef}
          onChange={() => persist()}
          data-study-form
          key={selected?.id ?? "new"}
          onSubmit={(e) => {
            e.preventDefault();
            if (saving.current || pending || reading) return;
            const f = form(e);
            persist();
            void run(async () => {
              saving.current = true;
              try {
                const body = editor!.getJSON();
                const fingerprint = JSON.stringify({
                  f,
                  body,
                  usedType,
                  opponentType,
                });
                if (request.current?.fingerprint !== fingerprint)
                  request.current = { fingerprint, id: localId() };
                persist();
                const row = await saveStudy(
                  {
                    ...(selected?.id
                      ? { id: selected.id, revision: selected.revision }
                      : { id: draftId }),
                    request_id: request.current.id,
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
                      ...((selected?.metadata as Record<string, unknown>) ??
                        {}),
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
                            representative_pokemon:
                              pokemonChoices(opponentType),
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
                if (!active.current) return;
                // Commit succeeded. Refresh errors must not cause a new create or erase the draft.
                try {
                  await message();
                } catch {
                  setError(
                    "保存は完了しました。一覧の更新に失敗しました。再読込してください。",
                  );
                }
                if (!active.current) return;
                ready.current = false;
                try {
                  await clearDraft();
                } catch {
                  /* Saved content remains on the server. */
                }
                if (!active.current) return;
                editor?.commands.setContent(
                  row.body as Parameters<typeof editor.commands.setContent>[0],
                );
                clean();
                setSelected(row);
                setPage("study-detail", row.id, true);
                if (row.attachmentCleanupPending)
                  setError(
                    "保存しました。未使用画像の回収に失敗しました。再編集の「未完了画像を回収」から再試行できます。",
                  );
              } finally {
                saving.current = false;
              }
            });
          }}
        >
          <fieldset
            disabled={
              pending ||
              reading ||
              Boolean(selected?.snapshot) ||
              Boolean(selected && selected.owner !== user)
            }
          >
            <div className="study-meta">
              {field(
                "title",
                "タイトル",
                value("title", str(selected, "title")),
              )}
              {envSelect(
                "environment_id",
                value(
                  "environment_id",
                  str(selected, "environment_id") || creationEnvironment,
                ),
              )}
              <label>
                種類
                <SelectControl
                  name="kind"
                  defaultValue={value(
                    "kind",
                    str(selected, "kind") || "matchup",
                  )}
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
                  defaultValue={value(
                    "scope",
                    str(selected, "scope") || "private",
                  )}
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
                  defaultValue={value(
                    "tags",
                    String(
                      (selected?.metadata as Record<string, unknown>)?.tags ??
                        "",
                    ),
                  )}
                />
              </label>
              <label>
                検証状態
                <SelectControl
                  name="status"
                  defaultValue={value(
                    "status",
                    String(
                      (selected?.metadata as Record<string, unknown>)?.status ??
                        "未検証",
                    ),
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
                  defaultValue={value(
                    "video",
                    String(
                      (selected?.metadata as Record<string, unknown>)?.video ??
                        "",
                    ),
                  )}
                />
              </label>
              <label>
                関連対面考察
                <SelectControl
                  name="matchup"
                  defaultValue={value(
                    "matchup",
                    String(
                      (selected?.metadata as Record<string, unknown>)
                        ?.matchup ?? "",
                    ),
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
                本文画像（保存前に選択できます）
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (
                      file.size > 5 * 1024 * 1024 ||
                      !["image/png", "image/jpeg", "image/webp"].includes(
                        file.type,
                      )
                    ) {
                      setAttachmentStatus(
                        "画像は5MB以内のPNG/JPEG/WebPを選んでください",
                      );
                      return;
                    }
                    setReading(true);
                    setAttachmentStatus("画像を読み込み中です…");
                    const reader = new FileReader();
                    readers.current.add(reader);
                    reader.onload = () => {
                      readers.current.delete(reader);
                      editor
                        ?.chain()
                        .focus("end")
                        .setImage({
                          src: String(reader.result),
                          title: localId(),
                        })
                        .run();
                      markDirty();
                      persist();
                      setReading(false);
                      setAttachmentStatus(
                        "画像を追加しました。保存時にアップロードします。不要な画像は本文で選択して削除できます。",
                      );
                    };
                    reader.onerror = () => {
                      readers.current.delete(reader);
                      setReading(false);
                      setAttachmentStatus(
                        "画像を読み込めませんでした。選び直してください。",
                      );
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <p aria-live="polite" className="muted">
                {attachmentStatus}
              </p>
              <p className="muted">
                未保存の本文・画像はこの端末に下書きとして残ります。共有端末では利用後に下書きを破棄してください。
              </p>
              {draftWarning && (
                <p aria-live="polite" className="notice">
                  {draftWarning}
                </p>
              )}
              <Button
                onClick={async () => {
                  if (
                    !window.confirm(
                      "この端末の下書きを破棄して、保存済みの内容に戻しますか？",
                    )
                  )
                    return;
                  ready.current = false;
                  try {
                    await clearDraft();
                    clean();
                    window.location.reload();
                  } catch (error) {
                    ready.current = true;
                    setDraftWarning(userMessage(error));
                  }
                }}
              >
                端末の下書きを破棄
              </Button>
              {selected && (
                <Button
                  onClick={() =>
                    void run(async () => {
                      await images.cleanupPending?.(selected.id);
                      setError(
                        "1日以上前の未完了画像を回収しました。本文と端末の下書きは保持しています。",
                      );
                    })
                  }
                >
                  未完了画像を回収
                </Button>
              )}
              <div className="toolbar">
                <Button
                  type="button"
                  aria-pressed={toolbar?.heading ?? false}
                  onClick={() =>
                    editor?.chain().focus().toggleHeading({ level: 2 }).run()
                  }
                >
                  見出し
                </Button>
                <Button
                  type="button"
                  aria-pressed={toolbar?.bulletList ?? false}
                  onClick={() =>
                    editor?.chain().focus().toggleBulletList().run()
                  }
                >
                  箇条書き
                </Button>
              </div>
              <EditorContent editor={editor} aria-label="座学本文" />
              <p
                id="study-save-result"
                hidden={!pending && !model.error}
                aria-live="polite"
                className="notice"
              >
                {pending
                  ? "保存中です。画面を開いたままお待ちください。"
                  : model.error}
              </p>
              <Button
                type="submit"
                aria-describedby="study-save-result"
                disabled={pending || reading}
                aria-busy={pending}
              >
                {pending
                  ? "保存中…（画像もアップロードしています）"
                  : "保存する"}
              </Button>
            </div>
          </fieldset>
        </Form>
      )}
      {selected && page === "study-detail" && (
        <>
          {selected.owner === user && !selected.snapshot && (
            <section>
              <h2>練習回へ元資料を共有</h2>
              <Form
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
                  {rows("practices")
                    .filter((p) =>
                      rows("participants").some(
                        (r) => r.practice_id === p.id && r.user_id === user,
                      ),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {str(p, "title")}
                      </option>
                    ))}
                </SelectControl>
                <p>
                  元資料の本文・添付画像と、この回のレビューを参加者が閲覧できます。今後保存する編集も反映されます。
                </p>
                <Button type="submit">元資料を参加者に共有</Button>
              </Form>
              {rows("practice_studies")
                .filter((r) => r.document_id === selected.id)
                .map((r) => (
                  <p key={r.id}>
                    {str(
                      rows("practices").find((p) => p.id === r.practice_id),
                      "title",
                    )}
                    <Button
                      onClick={() =>
                        void run(async () => {
                          await rpc("unshare_study_reference", {
                            source: selected.id,
                            target: r.practice_id,
                          });
                          await message();
                        })
                      }
                    >
                      この回の共有から外す（元資料は残す）
                    </Button>
                  </p>
                ))}
            </section>
          )}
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
            editor={editor}
            document={selected}
            threads={rows("threads")}
            sharedPractices={rows("practices").filter(
              (p) =>
                rows("practice_studies").some(
                  (r) =>
                    r.document_id === selected.id && r.practice_id === p.id,
                ) &&
                rows("participants").some(
                  (r) => r.practice_id === p.id && r.user_id === user,
                ),
            )}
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
          {selected.owner === user && (
            <section>
              <h2>資料の管理</h2>
              {!selected.snapshot && (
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
              )}
              <Button
                type="button"
                disabled={pending}
                onClick={() => {
                  setDeleteConfirmed(false);
                  setDeleteError("");
                  deleteDialog.current?.showModal();
                }}
              >
                この座学を削除
              </Button>
              <dialog
                ref={deleteDialog}
                aria-labelledby="delete-study-title"
                onCancel={(event) => {
                  if (deleting) event.preventDefault();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
              >
                <h2 id="delete-study-title">座学の削除確認</h2>
                <p>対象：{str(selected, "title")}</p>
                {selected.snapshot ? (
                  <p>
                    旧固定共有版は独立したコピーです。この固定版とそのレビュー・専用画像だけを削除します。
                    原本・他の独立コピーとその画像は残ります。 共有先：
                    {str(
                      rows("practices").find(
                        (p) => p.id === selected.practice_id,
                      ),
                      "title",
                    ) || "練習回（名称を取得できません）"}
                  </p>
                ) : (
                  <>
                    <p>
                      参照共有は同じ原本を表示しています。削除すると次の共有先からも閲覧できなくなり、
                      この座学のレビュー・専用画像も削除されます。旧固定共有版などの独立コピーは残ります。
                    </p>
                    <p>
                      共有範囲：{scopeLabel[str(selected, "scope")] || "不明"}
                    </p>
                    <ul>
                      {rows("practice_studies")
                        .filter((r) => r.document_id === selected.id)
                        .map((r) => (
                          <li key={String(r.practice_id)}>
                            {str(
                              rows("practices").find(
                                (p) => p.id === r.practice_id,
                              ),
                              "title",
                            ) || "練習回（名称を取得できません）"}
                          </li>
                        ))}
                    </ul>
                  </>
                )}
                <p>
                  関連座学に保存済みの参照は開けなくなります。取り消せません。
                </p>
                <label>
                  <Input
                    type="checkbox"
                    checked={deleteConfirmed}
                    disabled={deleting}
                    onChange={(event) =>
                      setDeleteConfirmed(event.target.checked)
                    }
                  />
                  削除の影響を確認しました
                </label>
                {deleteError && <p role="alert">{deleteError}</p>}
                <div className="toolbar">
                  <Button
                    type="button"
                    autoFocus
                    disabled={deleting}
                    onClick={() => deleteDialog.current?.close()}
                  >
                    取消
                  </Button>
                  <Button
                    type="button"
                    disabled={!deleteConfirmed || deleting}
                    onClick={() => {
                      if (deleting || !deleteConfirmed) return;
                      setDeleting(true);
                      setDeleteError("");
                      void (async () => {
                        try {
                          const result = await deleteStudy({
                            ...selected,
                            sharedPracticeIds: rows("practice_studies")
                              .filter((r) => r.document_id === selected.id)
                              .map((r) => r.practice_id),
                          });
                          try {
                            await clearDraft();
                          } catch {
                            model.setError(
                              "座学は削除しましたが端末の下書きを消去できませんでした。端末の保存データを確認してください",
                            );
                          }
                          clean();
                          deleteDialog.current?.close();
                          setSelected(undefined);
                          setPage("studies");
                          await message();
                          if (result.cleanupPending)
                            model.setError(
                              "座学は削除しました。画像回収は未完了です。座学一覧から再試行できます",
                            );
                        } catch (error) {
                          setDeleteError(
                            userMessage(error) +
                              " 削除状態を再確認して再試行してください。",
                          );
                        } finally {
                          setDeleting(false);
                        }
                      })();
                    }}
                  >
                    {deleting
                      ? "削除中…"
                      : deleteError
                        ? "削除を再試行"
                        : "削除を確定"}
                  </Button>
                </div>
                <p>
                  Enterキーでは削除しません。確定ボタンをクリックまたはタップしてください。
                </p>
              </dialog>
            </section>
          )}
        </>
      )}
    </>
  );
}
