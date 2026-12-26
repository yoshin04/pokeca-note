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
  const state = notice.loading ? "loading" : notice.error ? "error" : "ready";
  const count = notice.next
    ? `${notice.items.length}+`
    : String(notice.items.length);
  const detail = notice.loading
    ? "未読のコメント・返信を取得中"
    : notice.error
      ? "未読のコメント・返信の件数を取得できません。お知らせを開いて再試行できます。"
      : `未読のコメント・返信：${notice.items.length}件${notice.next ? "超" : ""}。`;
  return (
    <>
      <Button
        className="notification-shortcut"
        aria-label={`お知らせを開く。${detail}`}
        title="お知らせ"
        aria-current={current ? "page" : undefined}
        onClick={onOpen}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {state === "ready" && notice.items.length > 0 && (
          <span className="notification-count" aria-hidden="true">
            {count}
          </span>
        )}
      </Button>
      <span className="notification-count-description" aria-live="polite">
        {detail}
      </span>
    </>
  );
}
