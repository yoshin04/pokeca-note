import { SelectControl } from "./SelectControl";
import { useState } from "react";
import { db, save } from "./data";
import { anchorValid, makeAnchor, sceneText } from "./domain";
import type { Row, Scene, Anchor } from "./domain";
type Props = {
  document: Row;
  threads: Row[];
  comments: Row[];
  user: string;
  refresh: () => Promise<void>;
  run: (fn: () => Promise<void>) => Promise<void>;
  bodyText: string;
  bodyQuote: () => string;
};
export function ReviewPanel({
  document: d,
  threads,
  comments,
  user,
  refresh,
  run,
  bodyText,
  bodyQuote,
}: Props) {
  const [quote, setQuote] = useState(""),
    [resolved, setResolved] = useState("all");
  const scenes = ((d.metadata as Record<string, unknown>)?.scenes ??
    []) as Scene[];
  const text = bodyText;
  return (
    <section>
      <h2>レビュー</h2>
      <p>
        本文全体または文章へコメントできます。旧ターンのレビューは元の関連を保持します。文章を選択して「選択を引用」を押すか、引用欄に対象の文章を入力してください。保存前の変更にはコメントできません。
      </p>
      <button
        type="button"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          setQuote(bodyQuote());
        }}
      >
        選択を引用
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(async () => {
            const anchor = makeAnchor(d.id, Number(d.revision), text, quote);
            if (quote && !anchor)
              throw Error(
                "引用が対象内で一意に一致しません。対象と文章を確認してください",
              );
            if (quote && bodyText !== d.plain)
              throw Error(
                d.snapshot
                  ? "旧固定版の表示本文は未変更です。引用の追加はできないため、全体コメントか既存スレッドへの返信をご利用ください"
                  : "先に統合本文を保存してください",
              );
            const t = await save("threads", {
              document_id: d.id,
              scene_id: null,
              scene_context: null,
              anchor,
            });
            await save("comments", { thread_id: t.id, body: f.get("body") });
            setQuote("");
            await refresh();
          });
        }}
      >
        <label>
          引用（任意・空欄なら対象全体）
          <textarea value={quote} onChange={(e) => setQuote(e.target.value)} />
        </label>
        <label>
          コメント
          <textarea name="body" required />
        </label>
        <button>全体 / 選択文章へ投稿</button>
      </form>
      <label>
        スレッド状態
        <SelectControl
          value={resolved}
          onChange={(e) => setResolved(e.target.value)}
        >
          <option value="all">すべて</option>
          <option value="open">未解決</option>
          <option value="closed">解決済み</option>
        </SelectControl>
      </label>
      {threads
        .filter(
          (t) =>
            t.document_id === d.id &&
            (resolved === "all" ||
              Boolean(t.resolved) === (resolved === "closed")),
        )
        .map((t) => {
          const s = scenes.find((s) => s.id === t.scene_id);
          const context = t.scene_context as Record<string, string> | null;
          const boundary = !t.scene_id;
          const source = t.scene_id ? (s ? sceneText(s) : "") : bodyText;
          return (
            <article key={t.id}>
              <small>
                {t.resolved ? "解決済み" : "未解決"} ·{" "}
                {t.scene_id
                  ? `ゲーム${context?.game}・${context?.player}視点・${context?.turn}ターン`
                  : "資料本文・全体"}
              </small>
              {!boundary && (
                <p role="note">
                  旧ターンは表示本文へ統合されています。元の関連を保持し、統合本文の別文章へ付け替えません。
                </p>
              )}
              {Boolean(t.anchor) && (
                <blockquote>
                  {boundary &&
                  anchorValid(
                    t.anchor as Anchor,
                    d.id,
                    Number(d.revision),
                    source,
                  )
                    ? "引用"
                    : "対象変更・要確認"}
                  ：{(t.anchor as Anchor).quote}
                </blockquote>
              )}
              {comments
                .filter((c) => c.thread_id === t.id)
                .map((c) => (
                  <p key={c.id}>{String(c.body)}</p>
                ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    await save("comments", {
                      thread_id: t.id,
                      body: f.get("body"),
                    });
                    await refresh();
                  });
                }}
              >
                <input aria-label="返信" name="body" required />
                <button>返信</button>
              </form>
              {t.author === user && (
                <button
                  onClick={() =>
                    void run(async () => {
                      if (db) {
                        const { error } = await db
                          .from("threads")
                          .update({ resolved: !t.resolved })
                          .eq("id", t.id);
                        if (error) throw error;
                      } else
                        await save("threads", { ...t, resolved: !t.resolved });
                      await refresh();
                    })
                  }
                >
                  {t.resolved ? "再開" : "解決"}
                </button>
              )}
            </article>
          );
        })}
    </section>
  );
}
