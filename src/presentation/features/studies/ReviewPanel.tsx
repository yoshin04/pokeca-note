import { conversationContext } from "./conversationContext";
import { useNotificationComments } from "./useNotificationComments";
import type { NotificationView } from "../../../application/notifications/study-notifications";
import { userMessage } from "../../violationMessages";
import { useCommentPane } from "./useCommentPane";
import type { ReviewTarget } from "./reviewTargets";
import { useState, useRef, useEffect, useContext, useMemo } from "react";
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
  practiceId?: string;
  notificationView?: NotificationView;
  refreshVersion?: number;
  retainNotificationReply?: (thread: string, comment: string) => void;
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
  practiceId = "",
  notificationView,
  refreshVersion = 0,
  retainNotificationReply,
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
  const conversation = notificationView?.conversation;
  const focusedThread =
    conversation?.status === "available" &&
    conversation.document.id === d.id &&
    String(conversation.thread.practice_id ?? "") ===
      (d.snapshot ? "" : practiceId) &&
    (!d.snapshot || !practiceId || d.practice_id === practiceId)
      ? conversation.thread
      : undefined;
  const notificationComments = useNotificationComments(
    user,
    focusedThread?.id,
    refreshVersion,
  );
  const reviewThreads = useMemo(
    () =>
      notificationView
        ? [
            ...threads.filter((t) => t.id !== notificationView.target.threadId),
            ...(focusedThread ? [focusedThread] : []),
          ]
        : threads,
    [threads, notificationView, focusedThread],
  );
  const focusedComments =
    conversation?.status === "available"
      ? [
          ...new Map(
            [
              conversation.comment,
              ...notificationComments.items,
              conversation.reply,
            ]
              .filter((c): c is StoredRecord => !!c)
              .map((c) => [c.id, c]),
          ).values(),
        ]
      : [];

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
  const context = conversationContext(d, contexts, practiceId);
  const postingContext = focusedThread
    ? { practiceId: (focusedThread.practice_id ?? null) as string | null }
    : context;
  const practiceContext = postingContext?.practiceId ?? "";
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
    const anchors = reviewThreads.filter(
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
  }, [
    editor,
    reviewThreads,
    d.id,
    d.revision,
    bodyText,
    activeThread,
    pane.open,
  ]);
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
  const notificationFocus =
    notificationView &&
    (focusedThread || conversation?.status === "unavailable")
      ? [
          notificationView.target.documentId,
          notificationView.target.threadId,
          notificationView.target.commentId,
          conversation?.status,
          conversation?.status === "available"
            ? (conversation.comment?.id ?? "deleted")
            : "",
          conversation?.status === "available" ? conversation.reply?.id : "",
        ].join("/")
      : "";
  const focusedNotification = useRef("");
  useEffect(() => {
    // A refresh may commit its conversation before ActionPending settles. Wait
    // for enabled controls and the final dialog DOM before moving focus once.
    if (!notificationView || !notificationFocus) {
      focusedNotification.current = "";
      return;
    }
    if (pending || !editor || focusedNotification.current === notificationFocus)
      return;
    pane.open();
    setResolved("all");
    setActiveThread(notificationView.target.threadId);
    if (conversation?.status === "available" && conversation.thread.anchor)
      showAnchor(conversation.thread.anchor as Anchor);
    let active = true;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!active) return;
        const id =
          conversation?.status === "available"
            ? conversation.comment
              ? `comment-${conversation.reply?.id ?? conversation.comment.id}`
              : "notification-comment-deleted"
            : "notification-unavailable";
        const target =
          document.getElementById(id) ??
          document.getElementById(
            `comment-thread-${notificationView.target.threadId}`,
          );
        target?.scrollIntoView({ block: "center" });
        target?.focus({ preventScroll: true });
        if (target && document.activeElement === target)
          focusedNotification.current = notificationFocus;
      }),
    );
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [notificationFocus, pending, editor]);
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
        data-comment-context={
          postingContext ? (postingContext.practiceId ?? "base") : "unavailable"
        }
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
          {notificationView && (
            <>
              <Button onClick={() => void run(refresh)}>この会話を更新</Button>
              {conversation?.status === "unavailable" && (
                <p id="notification-unavailable" tabIndex={-1} role="alert">
                  通知先の会話が削除されたか、閲覧できなくなりました。
                </p>
              )}
            </>
          )}
          <div className="comment-pane-header">
            <h2>コメント</h2>
            <Button className="comment-pane-back" onClick={pane.close}>
              本文へ戻る
            </Button>
          </div>

          {postingContext?.practiceId && (
            <p className="muted">この練習回の参加者に表示されます。</p>
          )}
          {!postingContext && (
            <p role="alert">コメントする練習回の座学一覧から開いてください。</p>
          )}
          {d.owner !== user &&
            context &&
            typeof d.content_version === "number" && (
              <div className="personal-review-state">
                <p aria-live="polite">
                  {context.practiceId ? `${context.label}：` : ""}
                  {context.reviewed ? "確認済み" : "未確認"}
                </p>
                <Button
                  disabled={pending}
                  onKeyDown={(event) => {
                    if (event.repeat && ["Enter", " "].includes(event.key))
                      event.preventDefault();
                  }}
                  onClick={(event) => {
                    if (event.detail > 1) return;
                    void run(async () => {
                      await rpc("set_study_review", {
                        target: d.id,
                        practice: practiceContext || null,
                        expected_version: d.content_version,
                        reviewed: !context.reviewed,
                      });
                      await refresh();
                    });
                  }}
                >
                  {context.reviewed ? "確認を取り消す" : "確認しました"}
                </Button>
              </div>
            )}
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
                if (!postingContext)
                  throw Error("コメントする練習回から開いてください");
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
              コメント
              <Textarea
                disabled={pending || !postingContext}
                ref={commentInput}
                name="body"
                required
              />
            </label>
            <details
              className="comment-quote"
              open={Boolean(quote || captured)}
            >
              <summary>文章を引用する（任意）</summary>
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
            </details>
            <Button variant="primary" type="submit" disabled={!postingContext}>
              コメントを投稿
            </Button>
          </Form>
          {reviewThreads.some(
            (t) =>
              t.document_id === d.id &&
              (t.practice_id ?? null) === (postingContext?.practiceId ?? null),
          ) && (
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
          )}
          {reviewThreads
            .filter(
              (t) =>
                t.document_id === d.id &&
                Boolean(postingContext) &&
                (t.practice_id ?? null) ===
                  (postingContext?.practiceId ?? null) &&
                (t.id === focusedThread?.id ||
                  resolved === "all" ||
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
                  {t.id === focusedThread?.id && (
                    <>
                      <p>
                        通知のスレッドを表示しています。
                        {t.resolved ? "この会話は解決済みです。" : ""}
                      </p>
                      {conversation?.status === "available" &&
                        !conversation.comment && (
                          <p
                            id="notification-comment-deleted"
                            tabIndex={-1}
                            role="note"
                            aria-live="polite"
                          >
                            通知のコメントは削除されています。現在読める会話を表示します。
                          </p>
                        )}
                    </>
                  )}
                  {(t.id === focusedThread?.id ? focusedComments : comments)
                    .filter((c) => c.thread_id === t.id)
                    .map((c) => (
                      <p
                        key={c.id}
                        id={`comment-${c.id}`}
                        tabIndex={-1}
                        className={
                          c.id === notificationView?.target.commentId
                            ? "notification-comment-target"
                            : undefined
                        }
                      >
                        {String(c.body)}
                      </p>
                    ))}
                  {t.id === focusedThread?.id && (
                    <>
                      <p aria-live="polite">
                        この会話のコメント {focusedComments.length}件を表示
                      </p>
                      {notificationComments.loading && (
                        <p>会話を読み込んでいます…</p>
                      )}
                      {notificationComments.error && (
                        <p role="alert">{notificationComments.error}</p>
                      )}
                      {notificationComments.next && (
                        <Button
                          disabled={notificationComments.loading}
                          onClick={() => void notificationComments.loadMore()}
                        >
                          この会話のほかのコメントを読み込む
                        </Button>
                      )}
                    </>
                  )}
                  <details
                    className="reply-disclosure"
                    open={t.id === focusedThread?.id}
                  >
                    <summary>返信する</summary>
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
                        let postedReplyId: string | undefined;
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
                            postedReplyId = replies.current.get(t.id)!.id;
                            replies.current.delete(t.id);
                          } else {
                            const saved = await save("comments", {
                              thread_id: t.id,
                              body: f.get("body"),
                            });
                            postedReplyId = saved.id;
                          }
                          if (postedReplyId)
                            retainNotificationReply?.(t.id, postedReplyId);
                          replyForm.reset();
                          await refresh();
                        });
                      }}
                    >
                      <Textarea aria-label="返信" name="body" required />
                      <Button type="submit" variant="primary">
                        返信
                      </Button>
                    </Form>
                  </details>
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
