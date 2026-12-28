import { Bell } from "lucide-react";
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
        <Bell aria-hidden="true" size={24} strokeWidth={2} />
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
