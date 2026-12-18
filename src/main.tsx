import { AuthEntry } from "./AuthEntry";
import { useNavigation } from "./navigation";
import { SelectControl } from "./SelectControl";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { PrivateImage } from "./PrivateImage";
import { unifiedBody, hasLegacy, studyTemplate, formatOf } from "./unified";
import {
  demo,
  db,
  list,
  save,
  rpc,
  localId,
  shareSnapshot,
  saveStudy,
  remove,
  abortSnapshot,
} from "./data";
import { practiceCalendar as calendar, marks } from "./domain";
import type { Row } from "./domain";
import "./style.css";
import { pokemonChoices } from "./pokemon";
import {
  captureInvite,
  finishAuthRedirect,
  signOut,
  clearInvite,
} from "./auth";
import { PendingMembership, MemberManager } from "./Members";
import { DeckDisplay } from "./PokemonIcon";
import { DeckTypeMaster, DeckTypePicker } from "./DeckTypeUI";
import { selectedType, typeLabel } from "./deckTypes";
import { deckParts, taxonomy } from "./dictionary";
import { EnvironmentChoice } from "./EnvironmentChoice";
import { ReviewPanel } from "./ReviewPanel";
const localDate = (value: string) => {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const roleLabel: Record<string, string> = {
  admin: "管理者",
  core: "コア",
  guest: "一般ゲスト",
};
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
const str = (r: Row | undefined, k: string) => String(r?.[k] ?? "");
function App() {
  const {
    page,
    routeId,
    navigate: setPage,
    clean,
    markDirty,
  } = useNavigation();
  const [tables, setTables] = useState<Record<string, Row[]>>({}),
    [user, setUser] = useState(demo ? "demo" : ""),
    [inviteToken, setInviteToken] = useState(() => captureInvite()),
    [error, setError] = useState(
      () => sessionStorage.getItem("pokeca-invite-error") ?? "",
    ),
    [selected, setSelected] = useState<Row>(),
    [query, setQuery] = useState(""),
    [usedType, setUsedType] = useState<Row>(),
    [opponentType, setOpponentType] = useState<Row>(),
    [editorText, setEditorText] = useState(""),
    [environmentDraft, setEnvironmentDraft] = useState<Row>(),
    [adminFormat, setAdminFormat] = useState("スタンダード");
  const [deckQuery, setDeckQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState("スタンダード"),
    [envFilter, setEnvFilter] = useState(""),
    [kindFilter, setKindFilter] = useState(""),
    [statusFilter, setStatusFilter] = useState(""),
    [fromFilter, setFromFilter] = useState(""),
    [toFilter, setToFilter] = useState(""),
    [fromVariant, setFromVariant] = useState(""),
    [toVariant, setToVariant] = useState("");
  const authUserRef = useRef(user);
  const loadedRoute = useRef("");
  const editor = useEditor({
    extensions: [StarterKit, PrivateImage],
    onUpdate: ({ editor: e }) => {
      if (page === "編集" && e.isFocused) markDirty();
      setEditorText(e.state.doc.textBetween(0, e.state.doc.content.size, "\n"));
    },
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const refresh = async () => {
    const requestedUser = authUserRef.current;
    const names = [
      "profiles",
      "environments",
      "settings",
      "decks",
      "deck_types",
      "legacy_deck_links",
      "documents",
      "practices",
      "participants",
      "threads",
      "comments",
      "snapshot_jobs",
      "legacy_archives",
    ];
    const rows = await Promise.all(names.map(list));
    if (db && requestedUser !== authUserRef.current) return;
    if (db && requestedUser && !rows[0].some((r) => r.id === requestedUser)) {
      setTables({});
      setSelected(undefined);
      editor?.commands.clearContent();
      clean();
      await signOut();
      throw Error(
        "認証セッションが失効しました。もう一度ログインしてください。",
      );
    }
    setTables(Object.fromEntries(names.map((n, i) => [n, rows[i]])));
  };
  useEffect(() => {
    editor?.setEditable(
      page === "編集" &&
        !selected?.snapshot &&
        (!selected || selected.owner === user),
    );
  }, [editor, selected, user, page]);
  useEffect(() => {
    if (!db) return;
    void finishAuthRedirect()
      .then(() => db!.auth.getSession())
      .then(({ data, error }) => {
        if (error)
          throw Error(
            "セッションを復元できません。ログインをやり直してください。",
          );
        setUser(data.session?.user.id ?? "");
      })
      .catch((e) => setError(String(e)));
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? "";
      if (authUserRef.current !== next) {
        setTables({});
        setSelected(undefined);
        setEditorText("");
        editor?.commands.clearContent();
        clean();
        setPage("座学ライブラリ");
      }
      authUserRef.current = next;
      setUser(next);
    });
    return () => data.subscription.unsubscribe();
  }, [editor]);
  useEffect(() => {
    if (user) void refresh().catch((e) => setError(String(e)));
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const focus = () => {
      void refresh().catch((e) => setError(String(e)));
    };
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [user]);
  useEffect(() => {
    if (
      tables.documents &&
      selected?.id &&
      !tables.documents.some((d) => d.id === selected.id)
    ) {
      setSelected(undefined);
      setPage("座学ライブラリ");
      editor?.commands.clearContent();
      setError("資料が削除されたか、閲覧権限が変更されました");
    }
  }, [tables]);
  const rows = (name: string) => tables[name] ?? [];
  const current = str(rows("settings")[0], "environment_id");
  const ownProfile = rows("profiles").find((r) => r.id === user);
  const membershipStatus = demo
    ? "active"
    : String(ownProfile?.status ?? "loading");
  const role =
    membershipStatus === "active" ? str(ownProfile, "role") : "guest";
  const open = (r?: Row, readOnly = false) => {
    if (!setPage(readOnly ? "座学詳細" : "編集", r?.id || "new")) return;
    loadedRoute.current =
      (readOnly ? "座学詳細" : "編集") + "/" + (r?.id || "new");
    setSelected(r);
    setUsedType(selectedType(r, "used", rows("deck_types"), rows("decks")));
    setOpponentType(
      selectedType(r, "opponent", rows("deck_types"), rows("decks")),
    );
    editor?.commands.setContent(unifiedBody(r));
    setEditorText(
      editor?.state.doc.textBetween(0, editor.state.doc.content.size, "\n") ??
        "",
    );
    clean();
  };
  useEffect(() => {
    if (!["編集", "座学詳細"].includes(page)) {
      loadedRoute.current = "";
      return;
    }
    const key = page + "/" + routeId;
    if (loadedRoute.current === key) return;
    const r =
      routeId && routeId !== "new"
        ? tables.documents?.find((d) => d.id === routeId)
        : undefined;
    if (routeId !== "new" && !r) return;
    loadedRoute.current = key;
    setSelected(r);
    setUsedType(
      selectedType(r, "used", tables.deck_types ?? [], tables.decks ?? []),
    );
    setOpponentType(
      selectedType(r, "opponent", tables.deck_types ?? [], tables.decks ?? []),
    );
    editor?.commands.setContent(unifiedBody(r));
    clean();
  }, [page, routeId, editor, tables.documents]);
  const practiceEditing =
    page === "練習編集"
      ? rows("practices").find((p) => p.id === routeId)
      : undefined;
  const form = (event: React.FormEvent<HTMLFormElement>) =>
    Object.fromEntries(new FormData(event.currentTarget));
  const creationEnvironment =
    formatFilter === "エクストラ"
      ? (rows("environments").find((e) => formatOf(e) === "エクストラ")?.id ??
        current)
      : current;
  const envSelect = (name = "environment_id", value = creationEnvironment) => (
    <EnvironmentChoice
      key={`${name}:${value}`}
      environments={rows("environments")}
      current={current}
      value={value}
      name={name}
    />
  );
  const environmentOf = (r: Row) =>
    rows("environments").find((e) => e.id === r.environment_id);
  const matchesFormat = (r: Row) =>
    !formatFilter || formatOf(environmentOf(r)) === formatFilter;
  const environmentBadge = (r: Row) => {
    const e = environmentOf(r);
    return `${formatOf(e)} · ${str(e, "name")}${formatOf(e) === "スタンダード" && r.environment_id !== current ? " · 過去環境" : ""}`;
  };
  const visibleDocuments = rows("documents").filter((r) => {
    if (r.published === false || !matchesFormat(r)) return false;
    const m = r.metadata as Record<string, unknown>;
    const from = deckParts(m.from),
      to = deckParts(m.to);
    return (
      (!envFilter || r.environment_id === envFilter) &&
      (!kindFilter || r.kind === kindFilter) &&
      (!statusFilter || m.status === statusFilter) &&
      (!fromFilter || from.family === fromFilter) &&
      (!fromVariant || from.variant === fromVariant) &&
      (!toFilter || to.family === toFilter) &&
      (!toVariant || to.variant === toVariant) &&
      JSON.stringify([r.title, unifiedBody(r), r.plain, m])
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  });
  const deckTaxonomy = taxonomy(
    rows("documents").filter(matchesFormat),
    rows("deck_types"),
  );
  const clearFilters = () => {
    setQuery("");
    setFormatFilter("");
    setEnvFilter("");
    setKindFilter("");
    setStatusFilter("");
    setFromFilter("");
    setFromVariant("");
    setToFilter("");
    setToVariant("");
  };
  const chips = [
    ...(query ? [{ label: `検索：${query}`, clear: () => setQuery("") }] : []),
    ...(formatFilter
      ? [{ label: formatFilter, clear: () => setFormatFilter("") }]
      : []),
    ...(envFilter
      ? [
          {
            label: `環境：${str(
              rows("environments").find((e) => e.id === envFilter),
              "name",
            )}`,
            clear: () => setEnvFilter(""),
          },
        ]
      : []),
    ...(kindFilter
      ? [{ label: kindLabel[kindFilter], clear: () => setKindFilter("") }]
      : []),
    ...(statusFilter
      ? [{ label: statusFilter, clear: () => setStatusFilter("") }]
      : []),
    ...(fromFilter
      ? [
          {
            label: `使用：${fromFilter}`,
            clear: () => {
              setFromFilter("");
              setFromVariant("");
            },
          },
        ]
      : []),
    ...(fromVariant
      ? [{ label: `使用型：${fromVariant}`, clear: () => setFromVariant("") }]
      : []),
    ...(toFilter
      ? [
          {
            label: `相手：${toFilter}`,
            clear: () => {
              setToFilter("");
              setToVariant("");
            },
          },
        ]
      : []),
    ...(toVariant
      ? [{ label: `相手型：${toVariant}`, clear: () => setToVariant("") }]
      : []),
  ];
  const field = (name: string, label: string, value = "", type = "text") => (
    <label>
      {label}
      <input name={name} defaultValue={value} type={type} required />
    </label>
  );
  const message = async () => {
    await refresh();
    setError("保存しました");
  };
  return (
    <main
      onClickCapture={(e) => {
        const target = e.target as HTMLElement;
        if (
          ["編集", "デッキ登録", "デッキ編集"].includes(page) &&
          target.closest("form") &&
          target.closest('button[type="button"]')
        )
          markDirty();
      }}
      onChangeCapture={(e) => {
        if (
          ["編集", "デッキ登録", "デッキ編集", "練習登録", "練習編集"].includes(
            page,
          ) &&
          (e.target as HTMLElement).closest("form")
        )
          markDirty();
      }}
      data-page={page}
      data-navigation={Boolean(user) && membershipStatus === "active"}
    >
      <header>
        <strong>
          ◈ ポケカ<span>ノート</span>
        </strong>
        <small>
          {demo
            ? "デモ · この端末内のみ"
            : !user
              ? "Supabase · 未ログイン"
              : membershipStatus === "pending"
                ? "Supabase · 承認待ち"
                : membershipStatus === "suspended"
                  ? "Supabase · 利用停止"
                  : `Supabase · ${roleLabel[role] || "確認中"}`}
        </small>
      </header>
      <aside>
        {demo
          ? "デモ体験中（Google未ログイン）。架空データはこの端末だけに保存されます。実認証はPCで npm run dev:auth を起動してください。"
          : "実データ接続モード。共有先を確認して保存してください。"}
      </aside>
      {error && (
        <p
          role="status"
          className="notice"
          data-tone={
            error === "保存しました" ||
            error === "最新の閲覧権限と資料を取得しました"
              ? "success"
              : "error"
          }
        >
          {error}
        </p>
      )}
      {!user ? (
        <AuthEntry run={run} />
      ) : membershipStatus !== "active" ? (
        <PendingMembership
          profile={ownProfile}
          token={inviteToken}
          onAccepted={async () => {
            await refresh();
            setInviteToken(
              sessionStorage.getItem("pokeca-pending-invite") ?? "",
            );
          }}
          run={run}
        />
      ) : (
        <>
          {inviteToken && (
            <aside>
              このアカウントは承認済みです。招待の再受諾は不要です。
              <button
                onClick={() => {
                  clearInvite();
                  setInviteToken("");
                }}
              >
                招待情報を閉じる
              </button>
            </aside>
          )}
          {!demo && (
            <button onClick={() => void run(signOut)}>ログアウト</button>
          )}
          <h1>{page === "デッキ" ? "デッキ種類" : page}</h1>
          <button
            onClick={() =>
              void run(async () => {
                await refresh();
                setError("最新の閲覧権限と資料を取得しました");
              })
            }
          >
            最新情報を取得
          </button>
          {["座学ライブラリ", "練習"].includes(page) && (
            <>
              <label className="format-control">
                形式で絞り込み
                <SelectControl
                  value={formatFilter}
                  onChange={(e) => {
                    setFormatFilter(e.target.value);
                    setEnvFilter("");
                  }}
                >
                  <option>スタンダード</option>
                  <option>エクストラ</option>
                  <option value="">すべて</option>
                </SelectControl>
              </label>
              <p className="muted">
                現行スタンダード：
                {str(
                  rows("environments").find((e) => e.id === current),
                  "name",
                )}
                。過去環境の資料も表示します。
              </p>
            </>
          )}
          {page === "座学ライブラリ" && (
            <>
              <button onClick={() => open()}>＋ 座学を書く</button>
              {rows("snapshot_jobs").length > 0 && (
                <section>
                  <h2>未完了の共有</h2>
                  <p>参加者には未公開です。中断した画像を回収できます。</p>
                  {rows("snapshot_jobs").map((j) => (
                    <button
                      key={String(j.document_id)}
                      onClick={() =>
                        void run(async () => {
                          await abortSnapshot({
                            id: String(j.document_id),
                            files: j.files as {
                              bucket: string;
                              src: string;
                              dest: string;
                            }[],
                          });
                          await message();
                        })
                      }
                    >
                      未完了の共有を回収
                    </button>
                  ))}
                </section>
              )}
              <label className="search-control">
                キーワード・タグ
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="手札干渉、序盤…"
                />
              </label>
              <details className="advanced-filters">
                <summary>詳細条件</summary>
                <div className="grid">
                  <label>
                    環境（任意）
                    <SelectControl
                      value={envFilter}
                      onChange={(e) => setEnvFilter(e.target.value)}
                    >
                      <option value="">全環境</option>
                      {rows("environments").map((e) => (
                        <option key={e.id} value={e.id}>
                          {str(e, "name")}
                        </option>
                      ))}
                    </SelectControl>
                  </label>
                  <label>
                    資料の種類
                    <SelectControl
                      value={kindFilter}
                      onChange={(e) => setKindFilter(e.target.value)}
                    >
                      <option value="">すべて</option>
                      {Object.entries(kindLabel).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </SelectControl>
                  </label>
                  <label>
                    検証状態で絞り込み
                    <SelectControl
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="">すべて</option>
                      <option>未検証</option>
                      <option>検証中</option>
                      <option>検証済み</option>
                    </SelectControl>
                  </label>
                  {(["from", "to"] as const).map((side) => {
                    const family = side === "from" ? fromFilter : toFilter,
                      variant = side === "from" ? fromVariant : toVariant;
                    return (
                      <div key={side}>
                        <label>
                          {side === "from"
                            ? "使用系統で絞り込み"
                            : "相手系統で絞り込み"}
                          <SelectControl
                            value={family}
                            onChange={(e) => {
                              if (side === "from") {
                                setFromFilter(e.target.value);
                                setFromVariant("");
                              } else {
                                setToFilter(e.target.value);
                                setToVariant("");
                              }
                            }}
                          >
                            <option value="">すべて</option>
                            {[...deckTaxonomy.keys()].sort().map((f) => (
                              <option key={f}>{f}</option>
                            ))}
                          </SelectControl>
                        </label>
                        <label>
                          {side === "from"
                            ? "使用型で絞り込み"
                            : "相手型で絞り込み"}
                          <SelectControl
                            value={variant}
                            disabled={!family}
                            onChange={(e) =>
                              side === "from"
                                ? setFromVariant(e.target.value)
                                : setToVariant(e.target.value)
                            }
                          >
                            <option value="">
                              {family ? "すべて" : "先に系統を選択"}
                            </option>
                            {[...(deckTaxonomy.get(family) ?? [])]
                              .sort()
                              .map((v) => (
                                <option key={v}>{v}</option>
                              ))}
                          </SelectControl>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </details>
              <div className="filter-chips" aria-label="使用中の条件">
                {chips.map((chip) => (
                  <button
                    key={chip.label}
                    aria-label={`${chip.label}を解除`}
                    onClick={chip.clear}
                  >
                    {chip.label} ×
                  </button>
                ))}
                {chips.length > 0 && (
                  <button onClick={clearFilters}>条件をすべて解除</button>
                )}
              </div>
              <p className="result-count" aria-live="polite">
                {visibleDocuments.length}件の座学 / 閲覧可能な
                {rows("documents").filter((d) => d.published !== false).length}
                件
              </p>
              <div className="document-grid">
                {visibleDocuments.map((r) => (
                  <article key={r.id}>
                    <small>
                      {scopeLabel[str(r, "scope")]} ·{" "}
                      {kindLabel[str(r, "kind")]}{" "}
                      {r.snapshot ? "· 固定共有版" : ""}
                    </small>
                    <p className="muted">{environmentBadge(r)}</p>
                    <h2>{str(r, "title")}</h2>
                    <div className="dictionary-types">
                      {(["used", "opponent"] as const).map((side) => {
                        const type = selectedType(
                          r,
                          side,
                          rows("deck_types"),
                          rows("decks"),
                        );
                        return type ? (
                          <span key={side}>
                            <DeckDisplay
                              type={type}
                              label={side === "used" ? "使用" : "相手"}
                            />
                          </span>
                        ) : null;
                      })}
                    </div>
                    <p>{str(r, "plain").slice(0, 140)}</p>
                    <button onClick={() => open(r, true)}>
                      読む・レビュー
                    </button>
                  </article>
                ))}
              </div>
              {!visibleDocuments.length && rows("documents").length > 0 && (
                <p>条件に合う座学はありません。</p>
              )}
              {!rows("documents").length && (
                <p>まだ資料はありません。最初の下書きを作成できます。</p>
              )}
            </>
          )}
          {["編集", "座学詳細"].includes(page) && (
            <>
              <p className="muted">
                下書きは本人のみ。練習共有版は編集できません。
              </p>
              <button onClick={() => setPage("座学ライブラリ")}>
                座学ライブラリへ戻る
              </button>
              {page === "座学詳細" && selected && (
                <article>
                  <h2>{str(selected, "title")}</h2>
                  <p>{environmentBadge(selected)}</p>
                  <p>
                    {kindLabel[str(selected, "kind")]} ·{" "}
                    {scopeLabel[str(selected, "scope")]}
                  </p>
                  <p>
                    {String(
                      (selected.metadata as Record<string, unknown>)?.tags ??
                        "",
                    )}
                  </p>
                  {Boolean(
                    (selected.metadata as Record<string, unknown>)?.video,
                  ) && (
                    <p>
                      動画URL：
                      {String(
                        (selected.metadata as Record<string, unknown>).video,
                      )}
                    </p>
                  )}
                  <EditorContent editor={editor} aria-label="座学本文" />
                  {selected.owner === user && !selected.snapshot && (
                    <button onClick={() => setPage("編集", selected.id)}>
                      この座学を編集
                    </button>
                  )}
                </article>
              )}
              {page === "編集" && (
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
                            ...((selected?.metadata as Record<
                              string,
                              unknown
                            >) ?? {}),
                            unifiedBodyVersion: 1,
                            tags: f.tags,
                            from: typeLabel(usedType),
                            to: typeLabel(opponentType),
                            deckTypeVersion: 1,
                            used_type: usedType
                              ? {
                                  id: usedType.id,
                                  family: usedType.family,
                                  variant: usedType.variant,
                                  name: usedType.name,
                                  icon: usedType.icon,
                                  representative_pokemon:
                                    pokemonChoices(usedType),
                                  pokemon_id: usedType.pokemon_id ?? null,
                                  pokemon_name: usedType.pokemon_name ?? null,
                                  pokemon_source:
                                    usedType.pokemon_source ?? null,
                                }
                              : null,
                            opponent_type: opponentType
                              ? {
                                  id: opponentType.id,
                                  family: opponentType.family,
                                  variant: opponentType.variant,
                                  name: opponentType.name,
                                  icon: opponentType.icon,
                                  representative_pokemon:
                                    pokemonChoices(opponentType),
                                  pokemon_id: opponentType.pokemon_id ?? null,
                                  pokemon_name:
                                    opponentType.pokemon_name ?? null,
                                  pokemon_source:
                                    opponentType.pokemon_source ?? null,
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
                      setPage("座学詳細", row.id, true);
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
                        label="使用デッキ"
                        types={rows("deck_types")}
                        value={usedType}
                        onChange={setUsedType}
                      />
                      <DeckTypePicker
                        label="相手デッキ"
                        types={rows("deck_types")}
                        value={opponentType}
                        onChange={setOpponentType}
                      />
                      <label>
                        タグ（カンマ区切り）
                        <input
                          name="tags"
                          defaultValue={String(
                            (selected?.metadata as Record<string, unknown>)
                              ?.tags ?? "",
                          )}
                        />
                      </label>
                      <label>
                        検証状態
                        <SelectControl
                          name="status"
                          defaultValue={String(
                            (selected?.metadata as Record<string, unknown>)
                              ?.status ?? "未検証",
                          )}
                        >
                          <option>未検証</option>
                          <option>検証中</option>
                          <option>検証済み</option>
                        </SelectControl>
                      </label>
                      <label>
                        動画URL（任意）
                        <input
                          name="video"
                          type="url"
                          defaultValue={String(
                            (selected?.metadata as Record<string, unknown>)
                              ?.video ?? "",
                          )}
                        />
                      </label>
                      <label>
                        関連対面考察
                        <SelectControl
                          name="matchup"
                          defaultValue={String(
                            (selected?.metadata as Record<string, unknown>)
                              ?.matchup ?? "",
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
                          <button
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
                          </button>
                        ))}
                      </div>
                      <label>
                        本文画像（先に下書きを保存）
                        <input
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
                                ![
                                  "image/png",
                                  "image/jpeg",
                                  "image/webp",
                                ].includes(file.type)
                              )
                                throw Error("PNG/JPEG/WebPのみ対応");
                              let path: string;
                              if (db) {
                                path = `${selected.id}/${localId()}`;
                                const { error } = await db.storage
                                  .from("study-images")
                                  .upload(path, file, {
                                    contentType: file.type,
                                  });
                                if (error) throw error;
                              } else {
                                path = await new Promise<string>(
                                  (resolve, reject) => {
                                    const reader = new FileReader();
                                    reader.onload = () =>
                                      resolve(String(reader.result));
                                    reader.onerror = reject;
                                    reader.readAsDataURL(file);
                                  },
                                );
                              }
                              editor
                                ?.chain()
                                .focus()
                                .setImage({ src: path })
                                .run();
                            });
                          }}
                        />
                      </label>
                      <div className="toolbar">
                        <button
                          type="button"
                          onClick={() =>
                            editor
                              ?.chain()
                              .focus()
                              .toggleHeading({ level: 2 })
                              .run()
                          }
                        >
                          見出し
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            editor?.chain().focus().toggleBulletList().run()
                          }
                        >
                          箇条書き
                        </button>
                      </div>
                      <EditorContent editor={editor} aria-label="座学本文" />
                      <button type="submit">保存する</button>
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
                      <button>この内容を参加者に共有</button>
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
                          <DeckDisplay type={type} label={String(label)} />
                        </p>
                      ) : null,
                    )}
                    {rows("documents")
                      .filter(
                        (d) =>
                          d.id ===
                            (selected.metadata as Record<string, unknown>)
                              ?.matchup && d.published !== false,
                      )
                      .map((d) => (
                        <button key={d.id} onClick={() => open(d, true)}>
                          {str(d, "title")}を開く
                        </button>
                      ))}
                  </section>
                  {rows("legacy_archives")
                    .filter((a) => a.document_id === selected.id)
                    .map((a) => (
                      <section key={String(a.document_id)}>
                        <p>
                          統合前の本文・旧項目・ターン記録は本人専用で保管されています。共有には含みません。
                        </p>
                        <button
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
                        </button>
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
                      <button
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
                      </button>
                      <p>削除しても共有済みの固定版は残ります。</p>
                      <label>
                        <input type="checkbox" id="delete-document-confirm" />
                        この元資料を削除する
                      </label>
                      <button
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
                            if (db) {
                              for (;;) {
                                const { data, error } = await db.storage
                                  .from("study-images")
                                  .list(selected.id, { limit: 100 });
                                if (error) throw error;
                                const paths = (data ?? []).map(
                                  (f) => `${selected.id}/${f.name}`,
                                );
                                if (!paths.length) break;
                                const removed = await db.storage
                                  .from("study-images")
                                  .remove(paths);
                                if (removed.error) throw removed.error;
                              }
                            }
                            await remove("documents", selected.id);
                            setSelected(undefined);
                            setPage("座学ライブラリ");
                            await message();
                          })
                        }
                      >
                        元資料を削除
                      </button>
                    </section>
                  )}
                </>
              )}
            </>
          )}
          {["デッキ", "デッキ登録", "デッキ編集"].includes(page) && (
            <DeckTypeMaster
              query={deckQuery}
              onQuery={setDeckQuery}
              mode={page === "デッキ" ? "list" : "form"}
              editingId={page === "デッキ編集" ? routeId : undefined}
              onEdit={(id) =>
                setPage(id ? "デッキ編集" : "デッキ登録", id ?? "new")
              }
              onList={() => setPage("デッキ")}
              types={rows("deck_types")}
              user={user}
              role={role}
              run={run}
              onSave={async (payload, id) => {
                if (id) await rpc("edit_deck_type", { target: id, payload });
                else await save("deck_types", payload);
                await message();
                clean();
                setPage("デッキ");
              }}
            />
          )}
          {["練習", "練習登録", "練習編集", "練習詳細"].includes(page) && (
            <>
              {page === "練習" ? (
                <button onClick={() => setPage("練習登録", "new")}>
                  ＋ 練習会を登録
                </button>
              ) : (
                <button onClick={() => setPage("練習")}>
                  練習会一覧へ戻る
                </button>
              )}
              {["練習登録", "練習編集"].includes(page) && (
                <form
                  key={routeId}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = form(e);
                    void run(async () => {
                      const starts = new Date(String(f.starts)).toISOString(),
                        ends = new Date(String(f.ends)).toISOString();
                      calendar({
                        id: "check",
                        title: String(f.title),
                        location: String(f.location),
                        starts,
                        ends,
                      });
                      const id = practiceEditing
                        ? (
                            await save("practices", {
                              id: practiceEditing.id,
                              ...f,
                              starts,
                              ends,
                            })
                          ).id
                        : String(
                            await rpc("create_practice", {
                              payload: { ...f, starts, ends },
                            }),
                          );
                      await message();
                      clean();
                      setPage("練習詳細", id);
                    });
                  }}
                >
                  <p className="muted">
                    入力する時間帯：
                    {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </p>
                  <label>
                    テーマ
                    <textarea
                      aria-label="テーマ"
                      name="title"
                      defaultValue={str(practiceEditing, "title")}
                      required
                    />
                  </label>
                  {field("location", "場所", str(practiceEditing, "location"))}
                  {field(
                    "starts",
                    "開始（端末の時間帯）",
                    practiceEditing
                      ? localDate(str(practiceEditing, "starts"))
                      : "",
                    "datetime-local",
                  )}
                  {field(
                    "ends",
                    "終了（端末の時間帯）",
                    practiceEditing
                      ? localDate(str(practiceEditing, "ends"))
                      : "",
                    "datetime-local",
                  )}
                  {envSelect(
                    "environment_id",
                    practiceEditing
                      ? str(practiceEditing, "environment_id")
                      : creationEnvironment,
                  )}
                  <button>
                    {practiceEditing ? "練習回の変更を保存" : "練習回を作成"}
                  </button>
                </form>
              )}
              {["練習", "練習詳細"].includes(page) &&
                rows("practices")
                  .filter((p) =>
                    page === "練習詳細" ? p.id === routeId : matchesFormat(p),
                  )
                  .map((p) => (
                    <article key={p.id}>
                      <h2 className="practice-theme">{str(p, "title")}</h2>
                      <small>{environmentBadge(p)}</small>
                      <p>
                        {new Date(str(p, "starts")).toLocaleString("ja-JP")} 〜{" "}
                        {new Date(str(p, "ends")).toLocaleString("ja-JP")}
                        <br />
                        {str(p, "location")}
                      </p>
                      {p.owner === user && (
                        <button onClick={() => setPage("練習編集", p.id)}>
                          この練習回を編集
                        </button>
                      )}
                      {page === "練習" && (
                        <button onClick={() => setPage("練習詳細", p.id)}>
                          詳細・参加者・資料
                        </button>
                      )}
                      {page === "練習詳細" && (
                        <>
                          <small>
                            予定には固定名「ポケカ練習会」・日時・場所のみ含みます。テーマ詳細は出力しません。
                          </small>
                          <div className="toolbar">
                            <button
                              onClick={() =>
                                void run(async () => {
                                  const c = calendar({
                                    id: p.id,
                                    title: str(p, "title"),
                                    location: str(p, "location"),
                                    starts: str(p, "starts"),
                                    ends: str(p, "ends"),
                                  });
                                  const url = URL.createObjectURL(
                                    new Blob([c.ics], {
                                      type: "text/calendar;charset=utf-8",
                                    }),
                                  );
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = "practice.ics";
                                  a.click();
                                  URL.revokeObjectURL(url);
                                })
                              }
                            >
                              ICSを保存
                            </button>
                            <a
                              target="_blank"
                              rel="noreferrer"
                              href={
                                calendar({
                                  id: p.id,
                                  title: str(p, "title"),
                                  location: str(p, "location"),
                                  starts: str(p, "starts"),
                                  ends: str(p, "ends"),
                                }).google
                              }
                            >
                              Google予定へ追加
                            </a>
                          </div>
                          {p.owner === user && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const f = form(e);
                                void run(async () => {
                                  await save("participants", {
                                    practice_id: p.id,
                                    user_id: f.user_id,
                                  });
                                  await message();
                                });
                              }}
                            >
                              {field("user_id", "参加者のユーザーUUID")}
                              <button>参加者追加</button>
                            </form>
                          )}
                          <h3>参加者</h3>
                          {rows("participants")
                            .filter((m) => m.practice_id === p.id)
                            .map((m) => (
                              <p key={String(m.user_id)}>
                                {String(m.user_id)}
                                {p.owner === user && m.user_id !== user && (
                                  <button
                                    onClick={() =>
                                      void run(async () => {
                                        await rpc("remove_participant", {
                                          target: p.id,
                                          member: m.user_id,
                                        });
                                        await message();
                                      })
                                    }
                                  >
                                    参加を取り消す
                                  </button>
                                )}
                              </p>
                            ))}
                          <p className="muted">
                            取消時は過去の回資料も閲覧できなくなります。開催終了だけでは権限は変わりません。管理者も非参加回を閲覧できません。
                          </p>
                          <button
                            onClick={() =>
                              open({
                                id: "",
                                owner: user,
                                kind: "reflection",
                                environment_id: p.environment_id,
                                title: str(p, "title") + "の振り返り",
                                metadata: {},
                                body: {
                                  type: "doc",
                                  content: [{ type: "paragraph" }],
                                },
                              })
                            }
                          >
                            非公開の振り返りを書く
                          </button>
                          <h3>共有資料</h3>
                          {rows("documents")
                            .filter((d) => d.practice_id === p.id)
                            .map((d) => (
                              <button key={d.id} onClick={() => open(d, true)}>
                                {str(d, "title")}
                              </button>
                            ))}
                        </>
                      )}
                    </article>
                  ))}
            </>
          )}
          {page === "メンバー" && role === "admin" && (
            <MemberManager user={user} run={run} refresh={refresh} />
          )}
          {page === "環境" && (
            <>
              <p>
                初期値は本人指定。公式ルールの自動判定ではありません。既存環境は不変、新しい環境を複製して追加します。
              </p>
              {rows("environments").map((e) => (
                <article key={e.id}>
                  <h2>
                    {str(e, "name")}
                    {current === e.id ? " · 現行" : ""}
                  </h2>
                  <p>
                    {formatOf(e) === "エクストラ"
                      ? "エクストラ：標準マーク制限なし（自動適法判定なし）"
                      : `${str(e, "format")} / 最新 ${str(e, "latest_mark")} / 許可 ${(e.marks as string[]).join("・")}`}
                  </p>
                  <p>
                    {str(e, "starts")} 〜 {str(e, "ends") || "終了未設定"}
                  </p>
                  {role === "admin" && (
                    <button
                      onClick={() => {
                        setEnvironmentDraft(e);
                        setAdminFormat(formatOf(e));
                      }}
                    >
                      この環境を複製して編集
                    </button>
                  )}
                  {role === "admin" && formatOf(e) === "スタンダード" && (
                    <button
                      onClick={() =>
                        void run(async () => {
                          await rpc("choose_environment", { target: e.id });
                          await message();
                        })
                      }
                    >
                      現行として選択
                    </button>
                  )}
                </article>
              ))}
              {role === "admin" && (
                <form
                  key={environmentDraft?.id ?? "new-environment"}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = form(e);
                    void run(async () => {
                      await rpc("add_environment", {
                        payload: {
                          ...f,
                          marks:
                            f.format === "エクストラ"
                              ? []
                              : String(f.marks)
                                  .split(/[\s,、]+/)
                                  .filter(Boolean),
                          latest_mark:
                            f.format === "エクストラ" ? null : f.latest_mark,
                        },
                      });
                      await message();
                    });
                  }}
                >
                  <h2>新環境版を追加</h2>
                  {field(
                    "name",
                    "呼称",
                    environmentDraft
                      ? str(environmentDraft, "name") + "（複製）"
                      : "新環境",
                  )}
                  <label>
                    形式
                    <SelectControl
                      name="format"
                      value={adminFormat}
                      onChange={(e) => setAdminFormat(e.target.value)}
                    >
                      <option>スタンダード</option>
                      <option>エクストラ</option>
                    </SelectControl>
                  </label>
                  {adminFormat === "スタンダード" && (
                    <>
                      <label>
                        最新マーク
                        <SelectControl
                          name="latest_mark"
                          defaultValue={
                            str(environmentDraft, "latest_mark") || "J"
                          }
                        >
                          {marks.map((m) => (
                            <option key={m}>{m}</option>
                          ))}
                        </SelectControl>
                      </label>
                      {field(
                        "marks",
                        "許可マーク（カンマ区切り）",
                        (environmentDraft?.marks as string[] | undefined)?.join(
                          ",",
                        ) || "H,I,J",
                      )}
                    </>
                  )}
                  {field(
                    "starts",
                    "開始",
                    str(environmentDraft, "starts"),
                    "date",
                  )}
                  <label>
                    終了（任意）
                    <input name="ends" type="date" />
                  </label>
                  <button>履歴を保持して新規追加</button>
                </form>
              )}
              <section>
                <h2>自分のアカウント</h2>
                <p>参加者登録に使用するユーザーID：</p>
                <code>{user}</code>
                <p>登録してもらう相手に、このIDを本人から伝えてください。</p>
              </section>
            </>
          )}
          <nav>
            {[
              "座学ライブラリ",
              "デッキ",
              "練習",
              "環境",
              ...(role === "admin" ? ["メンバー"] : []),
            ].map((p) => (
              <button
                key={p}
                aria-label={
                  p === "座学ライブラリ" ? "座学ライブラリ" : undefined
                }
                aria-current={
                  page === p ||
                  (["編集", "座学詳細"].includes(page) &&
                    p === "座学ライブラリ") ||
                  (page.startsWith("デッキ") && p === "デッキ") ||
                  (page.startsWith("練習") && p === "練習")
                    ? "page"
                    : undefined
                }
                onClick={() => setPage(p)}
              >
                {p === "座学ライブラリ"
                  ? "座学"
                  : p === "デッキ"
                    ? "デッキ種類"
                    : p}
              </button>
            ))}
          </nav>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
