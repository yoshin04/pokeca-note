import { practiceSubmission } from "../features/practices/practiceSubmission";
import { useState } from "react";
import type { AppController } from "../hooks/useAppController";
import { Button } from "../../shared/ui/Controls";
import { reviewTargets } from "../features/studies/reviewTargets";
import { useServices } from "../ServicesContext";

type Model = Pick<
  AppController,
  "rows" | "user" | "role" | "open" | "run" | "refresh" | "setPage"
>;
export function NotificationsPage({ model }: { model: Model }) {
  const { rows, user, role, open, run, refresh } = model;
  const { rpc } = useServices();
  const [onlyUnread, setOnlyUnread] = useState(true);
  const queue = rows("documents").filter((d) =>
    reviewTargets(d, user, role, rows).some((c) => !c.reviewed),
  );
  const notifications = rows("study_notifications")
    .filter((n) => n.recipient === user && (!onlyUnread || !n.read_at))
    .filter(
      (n) =>
        rows("documents").some((d) => d.id === n.document_id) &&
        rows("threads").some((t) => t.id === n.thread_id),
    )
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return (
    <>
      <section aria-label="練習への提出案内">
        <h2>参加する練習への提出</h2>
        {rows("practices")
          .filter(
            (p) =>
              Date.parse(String(p.starts)) > Date.now() &&
              rows("participants").some(
                (r) => r.practice_id === p.id && r.user_id === user,
              ),
          )
          .filter((p) => !practiceSubmission(p.id, user, rows).matched)
          .map((p) => (
            <article key={p.id}>
              <h3>{String(p.title)}</h3>
              <p>{practiceSubmission(p.id, user, rows).message}</p>
              <p>参加とLGTMは別の状態です。未提出でも参加できます。</p>
              <Button onClick={() => model.setPage("practice-detail", p.id)}>
                参加予定を開く
              </Button>
            </article>
          ))}
      </section>
      <section aria-labelledby="lgtm-queue-title">
        <h2 id="lgtm-queue-title">自分が未LGTMの座学</h2>
        <p>
          閲覧できる他の人の座学です。コメントの投稿やお知らせの既読ではLGTM済みになりません。本文が更新されたら、もう一度内容を確認してください。
        </p>
        {queue.length === 0 && <p>未LGTMの座学はありません。</p>}
        {queue.map((d) => (
          <article key={d.id}>
            <h3>{String(d.title)}</h3>
            <p>
              {reviewTargets(d, user, role, rows)
                .filter((c) => !c.reviewed)
                .map((c) => c.label)
                .join("・")}
            </p>
            <Button onClick={() => open(d, true)}>座学を開く</Button>
          </article>
        ))}
      </section>
      <section aria-labelledby="comment-notifications-title">
        <h2 id="comment-notifications-title">
          自分の座学へのコメント・自分への返信
        </h2>
        <label>
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
          />
          未読のお知らせだけ
        </label>
        {notifications.length === 0 && <p>表示するお知らせはありません。</p>}
        {notifications.map((n) => {
          const d = rows("documents").find((d) => d.id === n.document_id)!;
          const t = rows("threads").find((t) => t.id === n.thread_id)!;
          return (
            <article key={n.id}>
              <h3>
                {String(d.title)}：
                {n.kind === "reply"
                  ? "返信が届きました"
                  : "コメントが届きました"}
              </h3>
              <p>
                {t.practice_id
                  ? String(
                      rows("practices").find((p) => p.id === t.practice_id)
                        ?.title ?? "練習回",
                    )
                  : "座学へのコメント"}{" "}
                · {n.read_at ? "既読" : "未読"}
              </p>
              <Button onClick={() => open(d, true)}>座学を開く</Button>
              <Button
                onClick={() =>
                  void run(async () => {
                    await rpc("set_study_notification_read", {
                      target: n.id,
                      seen: !n.read_at,
                    });
                    await refresh();
                  })
                }
              >
                {n.read_at ? "未読に戻す" : "既読にする"}
              </Button>
            </article>
          );
        })}
      </section>
    </>
  );
}
