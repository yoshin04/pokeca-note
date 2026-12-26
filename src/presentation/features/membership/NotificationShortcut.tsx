import { useId } from "react";
import { Button } from "../../../shared/ui/Controls";
import { useStudyNotifications } from "../studies/useStudyNotifications";
export function NotificationShortcut({
  userId,
  refreshVersion,
  current,
  onOpen,
}: {
  userId: string;
  refreshVersion: number;
  current: boolean;
  onOpen: () => void;
}) {
  const notice = useStudyNotifications(userId, true, refreshVersion);
  const description = useId();
  const state = notice.loading ? "loading" : notice.error ? "error" : "ready";
  const count = notice.next
    ? `${notice.items.length}+`
    : String(notice.items.length);
  const detail = notice.loading
    ? "未読のコメント・返信を取得中"
    : notice.error
      ? "未読のコメント・返信の件数を取得できません。お知らせを開いて再試行できます。"
      : `未読のコメント・返信：${notice.items.length}件${notice.next ? "超" : ""}。確認待ちの座学は含みません。`;
  return (
    <>
      <Button
        className="notification-shortcut"
        aria-label="お知らせを開く"
        aria-describedby={description}
        title="お知らせ"
        aria-current={current ? "page" : undefined}
        onClick={onOpen}
      >
        <span aria-hidden="true">🔔</span>
        <span className="notification-shortcut-text">お知らせ</span>
        <span
          className="notification-count"
          data-state={state}
          data-unread={state === "ready" && notice.items.length > 0}
          aria-hidden="true"
        >
          {notice.loading ? "…" : notice.error ? "!" : count}
        </span>
      </Button>
      <span
        id={description}
        className="notification-count-description"
        aria-live="polite"
      >
        {detail}
      </span>
    </>
  );
}
