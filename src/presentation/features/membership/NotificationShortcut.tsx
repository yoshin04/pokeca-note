import { Button } from "../../../shared/ui/Controls";
export function NotificationShortcut({
  notice,
  current,
  onOpen,
}: {
  notice: { count?: number; loading: boolean; error: string };
  current: boolean;
  onOpen: () => void;
}) {
  const state = notice.loading ? "loading" : notice.error ? "error" : "ready";
  const value = notice.count;
  const count = value === 100 ? "99+" : String(value);
  const detail = notice.loading
    ? "未読のコメント・返信を取得中"
    : notice.error
      ? "未読のコメント・返信の件数を取得できません。お知らせを開いて再試行できます。"
      : `未読のコメント・返信：${value === 100 ? "100件以上" : `${value}件`}。`;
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
          height="26"
          viewBox="0 0 24 26"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 4V3a2 2 0 0 1 4 0v1" />
          <path d="M5 11a7 7 0 0 1 14 0c0 6 1 7 3 10H2c2-3 3-4 3-10Z" />
          <path d="M9 21a3 3 0 0 0 6 0" />
        </svg>
        {state === "ready" && value !== undefined && value > 0 && (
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
