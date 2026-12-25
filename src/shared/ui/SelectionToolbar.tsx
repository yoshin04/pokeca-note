import type { ReactNode } from "react";
import { Button } from "./Controls";
/** Shared selection action; callers own the meaning and captured selection. */
export function SelectionToolbar({
  x,
  y,
  onActivate,
  children,
}: {
  x: number;
  y: number;
  onActivate: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="selection-toolbar"
      style={{ left: x, top: y }}
      role="toolbar"
      aria-label="選択範囲の操作"
    >
      <Button
        type="button"
        aria-keyshortcuts="Alt+Shift+M"
        onPointerDown={(e) => e.preventDefault()}
        onClick={onActivate}
      >
        {children}
      </Button>
    </div>
  );
}
