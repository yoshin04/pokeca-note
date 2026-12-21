import { useState } from "react";
import { Form, Button, Input, Textarea } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import { useServices } from "../../ServicesContext";

import type { Anchor, Scene } from "../../../domain/studies/review-anchor";
import type { StoredRecord } from "../../../application/records/stored-record";
import {
  anchorValid,
  makeAnchor,
  sceneText,
} from "../../../domain/studies/review-anchor";
type Props = {
  document: StoredRecord;
  threads: StoredRecord[];
  sharedPractices?: StoredRecord[];
  comments: StoredRecord[];
  user: string;
  refresh: () => Promise<void>;
  run: (fn: () => Promise<void>) => Promise<void>;
  bodyText: string;
  bodyQuote: () => string;
};
export function ReviewPanel({
  document: d,
  threads,
  sharedPractices = [],
  comments,
  user,
  refresh,
  run,
  bodyText,
  bodyQuote,
}: Props) {
  const { save } = useServices();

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
      <Button
        type="button"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          setQuote(bodyQuote());
        }}
      >
        選択を引用
      </Button>
      <Form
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
              practice_id: f.get("practice_id") || null,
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
        {sharedPractices.length > 0 && (
          <label>
            レビューの共有先
            <SelectControl
              name="practice_id"
              defaultValue={
                d.owner === user || d.scope === "core"
                  ? ""
                  : sharedPractices[0]?.id
              }
            >
              {(d.owner === user || d.scope === "core") && (
                <option value="">元資料の閲覧者のみ</option>
              )}
              {sharedPractices.map((p) => (
                <option key={p.id} value={p.id}>
                  {String(p.title)}の参加者
                </option>
              ))}
            </SelectControl>
          </label>
        )}
        <label>
          引用（任意・空欄なら対象全体）
          <Textarea value={quote} onChange={(e) => setQuote(e.target.value)} />
        </label>
        <label>
          コメント
          <Textarea name="body" required />
        </label>
        <Button type="submit">全体 / 選択文章へ投稿</Button>
      </Form>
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
              <p>
                {t.practice_id
                  ? `${String(sharedPractices.find((p) => p.id === t.practice_id)?.title ?? "練習回")}のレビュー`
                  : "元資料のレビュー"}
              </p>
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
              <Form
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
                <Input aria-label="返信" name="body" required />
                <Button type="submit">返信</Button>
              </Form>
              {t.author === user && (
                <Button
                  onClick={() =>
                    void run(async () => {
                      await save("threads", {
                        id: t.id,
                        resolved: !t.resolved,
                      });
                      await refresh();
                    })
                  }
                >
                  {t.resolved ? "再開" : "解決"}
                </Button>
              )}
            </article>
          );
        })}
    </section>
  );
}
