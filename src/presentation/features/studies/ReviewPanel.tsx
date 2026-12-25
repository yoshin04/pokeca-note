import { userMessage } from "../../violationMessages";
import { useCommentPane } from "./useCommentPane";
import type { ReviewTarget } from "./reviewTargets";
import { useState, useRef, useEffect, useContext } from "react";
import type { Editor } from "@tiptap/react";
import { SelectionToolbar } from "../../../shared/ui/SelectionToolbar";
import { selectionAnchor, anchorPositions } from "./selectionAnchor";
import {
  Form,
  Button,
  Textarea,
  ActionPending,
} from "../../../shared/ui/Controls";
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
  editor: Editor | null;
  document: StoredRecord;
  threads: StoredRecord[];
  sharedPractices?: StoredRecord[];
  comments: StoredRecord[];
  user: string;
  reviewTargets?: ReviewTarget[];
  refresh: () => Promise<void>;
  run: (fn: () => Promise<void>) => Promise<void>;
  bodyText: string;
  bodyQuote: () => string;
};
export function ReviewPanel({
  editor,
  document: d,
  threads,
  sharedPractices = [],
  comments,
  user,
  reviewTargets = [],
  refresh,
  run: runAction,
  bodyText,
  bodyQuote,
}: Props) {
  const pane = useCommentPane();
  const [commentError, setCommentError] = useState("");
  const run = (action: () => Promise<void>) =>
    runAction(async () => {
      setCommentError("");
      try {
        await action();
      } catch (error) {
        setCommentError(userMessage(error));
        throw error;
      }
    });
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const { save, rpc, localId } = useServices();
  const pending = useContext(ActionPending);
  const contexts =
    d.owner === user
      ? [
          { practiceId: null, label: "座学の閲覧者のみ", reviewed: false },
          ...sharedPractices.map((p) => ({
            practiceId: p.id,
            label: String(p.title),
            reviewed: false,
          })),
        ]
      : reviewTargets;
  const [practiceContext, setPracticeContext] = useState(
    contexts[0]?.practiceId ?? "",
  );
  const context = contexts.find(
    (c) => (c.practiceId ?? "") === practiceContext,
  );
  const reviewActions = useRef(new Map<string, number>());
  const replies = useRef(
    new Map<string, { fingerprint: string; id: string }>(),
  );

  const [quote, setQuote] = useState(""),
    [resolved, setResolved] = useState("all");
  const scenes = ((d.metadata as Record<string, unknown>)?.scenes ??
    []) as Scene[];
  const text = bodyText;
  const [captured, setCaptured] = useState<Anchor | null>(null);
  const [selection, setSelection] = useState<{
    anchor: Anchor;
    x: number;
    y: number;
  } | null>(null);
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const reviewForm = useRef<HTMLFormElement>(null);
  const pendingRequest = useRef<{ fingerprint: string; id: string } | null>(
    null,
  );
  const capture = (anchor: Anchor | null) => {
    if (!anchor) return;
    showAnchor(anchor);
    setCaptured(anchor);
    setQuote(anchor.quote);
    setSelection(null);
    pane.open();
    requestAnimationFrame(() => {
      commentInput.current?.focus();
      commentInput.current?.scrollIntoView({ block: "nearest" });
    });
  };
  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const native = window.getSelection();
      if (
        !native ||
        native.isCollapsed ||
        !native.anchorNode ||
        !native.focusNode ||
        !editor.view.dom.contains(native.anchorNode) ||
        !editor.view.dom.contains(native.focusNode)
      ) {
        setSelection(null);
        return;
      }
      const anchor = selectionAnchor(editor, d.id, Number(d.revision));
      if (!anchor) {
        setSelection(null);
        return;
      }
      const rect = native.getRangeAt(0).getBoundingClientRect();
      setSelection({
        anchor,
        x: Math.max(8, Math.min(rect.left, window.innerWidth - 210)),
        y: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 72)),
      });
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.code === "KeyM") {
        const anchor = selectionAnchor(editor, d.id, Number(d.revision));
        if (
          anchor &&
          window.getSelection()?.anchorNode &&
          editor.view.dom.contains(window.getSelection()!.anchorNode)
        ) {
          event.preventDefault();
          capture(anchor);
        }
      }
    };
    document.addEventListener("selectionchange", update);
    document.addEventListener("keydown", keyboard);
    editor.on("selectionUpdate", update);
    return () => {
      document.removeEventListener("selectionchange", update);
      document.removeEventListener("keydown", keyboard);
      editor.off("selectionUpdate", update);
      CSS.highlights?.delete("review-target");
    };
  }, [editor, d.id, d.revision, bodyText]);
  useEffect(() => {
    if (!editor) return;
    const anchors = threads.filter(
      (t) =>
        t.document_id === d.id &&
        !t.scene_id &&
        t.anchor &&
        anchorValid(t.anchor as Anchor, d.id, Number(d.revision), bodyText),
    );
    const ranges: Range[] = [];
    for (const thread of anchors) {
      const positions = anchorPositions(editor, thread.anchor as Anchor);
      if (!positions) continue;
      const from = editor.view.domAtPos(positions.from),
        to = editor.view.domAtPos(positions.to);
      const range = new Range();
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
      ranges.push(range);
    }
    if (typeof Highlight !== "undefined" && CSS.highlights)
      CSS.highlights.set("review-comments", new Highlight(...ranges));
    const activate = (event: MouseEvent) => {
      if (!window.getSelection()?.isCollapsed) return;
      const hit = editor.view.posAtCoords({
        left: event.clientX,
        top: event.clientY,
      });
      if (!hit) return;
      const matches = anchors.filter((thread) => {
        const positions = anchorPositions(editor, thread.anchor as Anchor);
        return (
          positions && hit.pos >= positions.from && hit.pos <= positions.to
        );
      });
      const thread =
        matches[
          (matches.findIndex((t) => t.id === activeThread) + 1) % matches.length
        ];
      if (!thread) return;
      setResolved("all");
      setActiveThread(thread.id);
      pane.open();
      requestAnimationFrame(() => {
        const target = document.getElementById(`comment-thread-${thread.id}`);
        target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        target?.focus({ preventScroll: true });
      });
    };
    editor.view.dom.addEventListener("click", activate);
    return () => {
      editor.view.dom.removeEventListener("click", activate);
      CSS.highlights?.delete("review-comments");
    };
  }, [editor, threads, d.id, d.revision, bodyText, activeThread, pane.open]);
  const showAnchor = (anchor: Anchor) => {
    if (!editor || !anchorValid(anchor, d.id, Number(d.revision), bodyText))
      return;
    const positions = anchorPositions(editor, anchor);
    if (!positions) return;
    const from = editor.view.domAtPos(positions.from),
      to = editor.view.domAtPos(positions.to);
    const range = new Range();
    range.setStart(from.node, from.offset);
    range.setEnd(to.node, to.offset);
    if (typeof Highlight !== "undefined" && CSS.highlights)
      CSS.highlights.set("review-target", new Highlight(range));
    else {
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
    (from.node.parentElement ?? editor.view.dom).scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  };
  return (
    <>
      <Button className="comment-pane-opener" onClick={pane.open}>
        コメントを開く
      </Button>
      {selection && (
        <SelectionToolbar
          x={selection.x}
          y={selection.y}
          onActivate={() => capture(selection.anchor)}
        >
          選択範囲にコメント
        </SelectionToolbar>
      )}
      <dialog
        ref={pane.dialog}
        role={pane.mobile ? "dialog" : "complementary"}
        className="comment-pane"
        aria-label="座学へのコメント"
        onCancel={(e) => {
          e.preventDefault();
          pane.close();
        }}
      >
        <section>
          {commentError && <p role="alert">{commentError}</p>}
          <div className="comment-pane-header">
            <h2>コメント</h2>
            <Button className="comment-pane-back" onClick={pane.close}>
              本文へ戻る
            </Button>
          </div>

          {contexts.length > 0 && (
            <label>
              コメント・確認の共有先
              <SelectControl
                disabled={pending}
                value={practiceContext}
                onChange={(e) => setPracticeContext(e.target.value)}
              >
                {contexts.map((c) => (
                  <option
                    key={c.practiceId ?? "base"}
                    value={c.practiceId ?? ""}
                  >
                    {c.practiceId ? `${c.label}の参加者` : c.label}
                  </option>
                ))}
              </SelectControl>
            </label>
          )}
          {d.owner !== user &&
            context &&
            typeof d.content_version === "number" && (
              <div className="personal-review-state">
                <p aria-live="polite">
                  {context.label}：
                  {context.reviewed
                    ? "自分はこの内容を確認済み"
                    : "自分は未確認（内容更新後は再確認が必要です）"}
                </p>
                <p className="muted">
                  開くだけでは確認済みになりません。「この内容を確認しました（LGTM）」を押したときだけ確認済みになります。コメント投稿や既読では変わりません。
                </p>
                <Button
                  disabled={pending}
                  onClick={() => {
                    const key = `${practiceContext}/${d.content_version}`;
                    if (
                      Date.now() - (reviewActions.current.get(key) ?? 0) <
                      700
                    )
                      return;
                    void run(async () => {
                      await rpc("set_study_review", {
                        target: d.id,
                        practice: practiceContext || null,
                        expected_version: d.content_version,
                        reviewed: !context.reviewed,
                      });
                      reviewActions.current.set(key, Date.now());
                      await refresh();
                    });
                  }}
                >
                  {context.reviewed
                    ? "自分の確認済みを取り消す"
                    : "この内容を確認しました（LGTM）"}
                </Button>
              </div>
            )}
          <p>
            本文全体または文章へコメントできます。旧ターンのコメントは元の関連を保持します。文章を選択して「選択を引用」を押すか、引用欄に対象の文章を入力してください。保存前の変更にはコメントできません。
          </p>
          <Button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              capture(
                editor
                  ? selectionAnchor(editor, d.id, Number(d.revision))
                  : null,
              );
              if (!editor) setQuote(bodyQuote());
            }}
          >
            選択を引用
          </Button>
          <Form
            ref={reviewForm}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                (event.nativeEvent.isComposing ||
                  event.target instanceof HTMLInputElement)
              )
                event.preventDefault();
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(async () => {
                const anchor =
                  captured && captured.quote === quote
                    ? captured
                    : makeAnchor(d.id, Number(d.revision), text, quote);
                if (
                  anchor &&
                  !anchorValid(anchor, d.id, Number(d.revision), text)
                )
                  throw Error(
                    "本文が変更されています。文章を選択し直してください",
                  );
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
                const fingerprint = JSON.stringify([
                  d.id,
                  practiceContext,
                  d.content_version,
                  anchor,
                  f.get("body"),
                ]);
                if (pendingRequest.current?.fingerprint !== fingerprint)
                  pendingRequest.current = { fingerprint, id: localId() };
                await rpc(
                  typeof d.content_version === "number"
                    ? "post_versioned_study_review"
                    : "post_study_review",
                  {
                    target: d.id,
                    practice: practiceContext || null,
                    ...(typeof d.content_version === "number"
                      ? { expected_version: d.content_version }
                      : {}),
                    quote_anchor: anchor,
                    comment_body: f.get("body"),
                    request_id: pendingRequest.current.id,
                  },
                );
                pendingRequest.current = null;
                setQuote("");
                setCaptured(null);
                if (commentInput.current) commentInput.current.value = "";
                await refresh();
              });
            }}
          >
            <label>
              引用（任意・空欄なら対象全体）
              <Textarea
                disabled={pending}
                value={quote}
                onChange={(e) => {
                  setCaptured(null);
                  setQuote(e.target.value);
                }}
              />
              {captured && (
                <small aria-live="polite">
                  選択した引用を保持しています。本文が変わった場合は選び直してください。
                </small>
              )}
            </label>
            <label>
              コメント
              <Textarea
                disabled={pending}
                ref={commentInput}
                name="body"
                required
              />
            </label>
            <p>
              本文選択後の「選択範囲にコメント」、または Alt+Shift+M
              で引用できます。Enterは改行です。
            </p>
            <Button
              type="button"
              onClick={() => {
                setQuote("");
                setCaptured(null);
                if (pane.mobile) pane.close();
                CSS.highlights?.delete("review-target");
                if (commentInput.current) commentInput.current.value = "";
              }}
            >
              コメント入力を取消
            </Button>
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
                <article
                  key={t.id}
                  id={`comment-thread-${t.id}`}
                  tabIndex={-1}
                  className={
                    activeThread === t.id
                      ? "comment-thread active"
                      : "comment-thread"
                  }
                >
                  <p>
                    {t.practice_id
                      ? `${String(sharedPractices.find((p) => p.id === t.practice_id)?.title ?? "練習回")}でのコメント`
                      : "座学へのコメント"}
                  </p>
                  <small>
                    {t.resolved ? "解決済み" : "未解決"} ·{" "}
                    {t.scene_id
                      ? `ゲーム${context?.game}・${context?.player}視点・${context?.turn}ターン`
                      : "座学の本文・全体"}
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
                      {boundary &&
                        anchorValid(
                          t.anchor as Anchor,
                          d.id,
                          Number(d.revision),
                          source,
                        ) && (
                          <Button
                            type="button"
                            onClick={() => {
                              setActiveThread(t.id);
                              if (pane.mobile) pane.close();
                              requestAnimationFrame(() =>
                                showAnchor(t.anchor as Anchor),
                              );
                            }}
                          >
                            引用箇所へ移動
                          </Button>
                        )}
                    </blockquote>
                  )}
                  {comments
                    .filter((c) => c.thread_id === t.id)
                    .map((c) => (
                      <p key={c.id}>{String(c.body)}</p>
                    ))}
                  <Form
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        event.nativeEvent.isComposing
                      )
                        event.preventDefault();
                    }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const replyForm = e.currentTarget;
                      void run(async () => {
                        if (typeof d.content_version === "number") {
                          const fingerprint = JSON.stringify([
                            t.id,
                            f.get("body"),
                            d.content_version,
                          ]);
                          if (
                            replies.current.get(t.id)?.fingerprint !==
                            fingerprint
                          )
                            replies.current.set(t.id, {
                              fingerprint,
                              id: localId(),
                            });
                          await rpc("post_versioned_study_reply", {
                            target_thread: t.id,
                            comment_body: f.get("body"),
                            request_id: replies.current.get(t.id)!.id,
                            expected_version: d.content_version,
                          });
                          replies.current.delete(t.id);
                        } else
                          await save("comments", {
                            thread_id: t.id,
                            body: f.get("body"),
                          });
                        replyForm.reset();
                        await refresh();
                      });
                    }}
                  >
                    <Textarea aria-label="返信" name="body" required />
                    <Button type="submit">返信</Button>
                  </Form>
                  {t.author === user && (
                    <details className="thread-actions">
                      <summary>スレッドの操作</summary>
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
                    </details>
                  )}
                </article>
              );
            })}
        </section>
      </dialog>
    </>
  );
}
