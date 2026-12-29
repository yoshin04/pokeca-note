import { practiceSubmission } from "../features/practices/practiceSubmission";
import { useStudyNotifications } from "../features/studies/useStudyNotifications";
import { useState } from "react";
import type { AppController } from "../hooks/useAppController";
import { Button } from "../../shared/ui/Controls";
import { reviewTargets } from "../features/studies/reviewTargets";
import { useServices } from "../ServicesContext";

type Model = Pick<
  AppController,
  | "rows"
  | "user"
  | "role"
  | "open"
  | "run"
  | "refresh"
  | "setPage"
  | "refreshVersion"
  | "openNotificationStudy"
>;
export function NotificationsPage({
  model,
  countError = "",
}: {
  model: Model;
  countError?: string;
}) {
  const { rows, user, role, open, run, refresh } = model;
  const { rpc } = useServices();
  const [onlyUnread, setOnlyUnread] = useState(true);
  const queue = rows("documents").filter((d) =>
    reviewTargets(d, user, role, rows).some((c) => !c.reviewed),
  );
  const notifications = useStudyNotifications(
    user,
    onlyUnread,
    model.refreshVersion,
  );
  const participation = rows("practices").filter(
    (p) =>
      Date.parse(String(p.starts)) > Date.now() &&
      rows("participants").some(
        (r) => r.practice_id === p.id && r.user_id === user,
      ) &&
      !practiceSubmission(p.id, user, rows).matched,
  );
  return (
    <>
      <section aria-labelledby="comment-notifications-title">
        <h2 id="comment-notifications-title">
          自分の座学へのコメント・自分への返信
        </h2>
        <div className="section-toolbar notification-toolbar">
          <label>
            <input
              type="checkbox"
              checked={onlyUnread}
              onChange={(e) => setOnlyUnread(e.target.checked)}
            />
            未読のお知らせだけ
          </label>
          <Button
            onClick={notifications.reload}
            disabled={notifications.loading}
          >
            お知らせを更新
          </Button>
          <p aria-live="polite">{notifications.items.length}件を表示</p>
        </div>
        {notifications.error && <p role="alert">{notifications.error}</p>}
        {countError && !notifications.error && (
          <p role="alert">
            未読件数を取得できませんでした。お知らせを更新して再試行してください。
          </p>
        )}
        {notifications.loading && (
          <p role="status">お知らせを読み込んでいます…</p>
        )}
        {!notifications.loading &&
          !notifications.error &&
          notifications.items.length === 0 && (
            <p>表示するお知らせはありません。</p>
          )}
        {notifications.items.map((n) => {
          return (
            <article
              className="notification-row"
              key={n.id}
              id={`notification-${n.id}`}
            >
              <div>
                <h3>
                  {n.documentTitle}：
                  {n.kind === "reply"
                    ? "返信が届きました"
                    : "コメントが届きました"}
                </h3>
                <p>
                  {n.practiceTitle ?? "座学へのコメント"} ·{" "}
                  {n.readAt ? "既読" : "未読"}
                </p>
              </div>
              <div className="row-actions">
                <Button
                  onClick={() =>
                    void run(async () => {
                      try {
                        await model.openNotificationStudy(n);
                      } finally {
                        notifications.reload();
                      }
                    })
                  }
                >
                  座学を開く
                </Button>
                <Button
                  className="text-action"
                  onClick={() =>
                    void run(async () => {
                      await rpc("set_study_notification_read", {
                        target: n.id,
                        seen: !n.readAt,
                      });
                      await refresh();
                    })
                  }
                >
                  {n.readAt ? "未読に戻す" : "既読にする"}
                </Button>
              </div>
            </article>
          );
        })}
        {notifications.next && (
          <Button
            disabled={notifications.loading}
            onClick={() => void notifications.loadMore()}
          >
            さらにお知らせを読み込む
          </Button>
        )}
      </section>
      {participation.length > 0 && (
        <section aria-label="練習への提出案内">
          <h2>参加する練習への提出</h2>
          {participation.map((p) => (
            <article key={p.id}>
              <h3>{String(p.title)}</h3>
              <p>{practiceSubmission(p.id, user, rows).message}</p>
              <Button onClick={() => model.setPage("practice-detail", p.id)}>
                参加予定を開く
              </Button>
            </article>
          ))}
        </section>
      )}
      <section aria-labelledby="lgtm-queue-title">
        <h2 id="lgtm-queue-title">確認待ちの座学</h2>

        {queue.length === 0 && <p>確認待ちの座学はありません。</p>}
        {queue.map((d) => (
          <article key={d.id}>
            <h3>{String(d.title)}</h3>
            <p>
              {reviewTargets(d, user, role, rows)
                .filter((c) => !c.reviewed)
                .map((c) => c.label)
                .join("・")}
            </p>
            <Button
              onClick={() =>
                open(
                  d,
                  true,
                  reviewTargets(d, user, role, rows).find((c) => !c.reviewed)
                    ?.practiceId ?? "",
                )
              }
            >
              座学を開く
            </Button>
          </article>
        ))}
      </section>
    </>
  );
}
