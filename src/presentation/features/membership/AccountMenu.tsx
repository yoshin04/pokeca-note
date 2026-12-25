import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../../shared/ui/Controls";

export function AccountMenu({
  name,
  status,
  onNotifications,
  onRefresh,
  onSignOut,
}: {
  name: string;
  status: string;
  onNotifications: () => void;
  onRefresh: () => void;
  onSignOut?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className="account-menu"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          close();
        }
        if (
          open &&
          ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
        ) {
          event.preventDefault();
          const buttons = Array.from(
            panel.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
          );
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : (index +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    buttons.length) %
                  buttons.length;
          buttons[next]?.focus();
        }
      }}
    >
      <button
        className="account-trigger"
        ref={trigger}
        type="button"
        aria-label="プロフィールメニュー"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <span className="account-avatar" aria-hidden="true">
          {name.slice(0, 1) || "◉"}
        </span>
        <span className="account-trigger-label">アカウント</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div
          className="account-panel"
          ref={panel}
          id={id}
          role="region"
          aria-label="アカウント操作"
        >
          <strong className="account-name">{name || "アカウント"}</strong>
          <p className="muted">{status}</p>
          <Button
            onClick={() => {
              close();
              onNotifications();
            }}
          >
            お知らせ
          </Button>
          <Button
            onClick={() => {
              close();
              onRefresh();
            }}
          >
            最新情報を取得
          </Button>
          {onSignOut && (
            <Button
              onClick={() => {
                close();
                onSignOut();
              }}
            >
              ログアウト
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
