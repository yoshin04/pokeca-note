import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";

export type SelectionOption = {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
  searchText?: string;
};

/** Business-independent single choice dialog. Only explicit selection changes the value. */
export function SelectionSheet({
  initialQuery = "",
  matchesSearch,
  dialogId,
  label,
  value,
  options,
  onSelect,
  onClose,
  renderOption,
  searchable = options.length > 7,
  emptyMessage = "一致する候補がありません。検索語を変えてください。",
}: {
  initialQuery?: string;
  matchesSearch?: (option: SelectionOption, query: string) => boolean;
  dialogId?: string;
  label: string;
  value: string;
  options: SelectionOption[];
  onSelect: (value: string) => void;
  onClose: () => void;
  renderOption?: (option: SelectionOption) => ReactNode;
  searchable?: boolean;
  emptyMessage?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    list = useRef<HTMLDivElement>(null),
    initial = useRef(true),
    composingInput = useRef(false);
  const [query, setQuery] = useState(initialQuery),
    [active, setActive] = useState(value);
  const id = useId();
  const normalize = (text: string) =>
    text.normalize("NFKC").toLocaleLowerCase();
  const filtered = options.filter((option) =>
    matchesSearch
      ? matchesSearch(option, query)
      : normalize(
          `${option.label} ${option.group ?? ""} ${option.searchText ?? ""}`,
        ).includes(normalize(query.trim())),
  );
  const enabled = filtered.filter((option) => !option.disabled);
  const current = enabled.some((option) => option.value === active)
    ? active
    : enabled[0]?.value;
  const focusOption = (next: string | undefined) => {
    if (next === undefined) return;
    setActive(next);
    const element = Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>("[role=option]") ?? [],
    ).find((button) => button.dataset.value === next);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => {
    const element = dialog.current!,
      opener = document.activeElement as HTMLElement | null;
    element.showModal();
    const resize = () => {
      const viewport = window.visualViewport;
      element.style.setProperty(
        "--selection-viewport-height",
        `${viewport?.height ?? window.innerHeight}px`,
      );
      element.style.setProperty(
        "--selection-viewport-bottom",
        `${Math.max(0, window.innerHeight - ((viewport?.height ?? window.innerHeight) + (viewport?.offsetTop ?? 0)))}px`,
      );
    };
    resize();
    window.visualViewport?.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    return () => {
      element.close();
      window.visualViewport?.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!initial.current) return;
    initial.current = false;
    const button = Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>("[role=option]") ?? [],
    ).find((button) => button.dataset.value === current);
    if (button) {
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: "nearest" });
    }
  });
  const keyboard = (event: KeyboardEvent<HTMLDialogElement>) => {
    const input = event.target instanceof HTMLInputElement;
    const composing =
      composingInput.current ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229;
    // IME must own its confirmation/arrows; never activate options while composing.
    if (composing) {
      event.stopPropagation();
      return;
    }
    if (event.key === "Tab") {
      const focusable = Array.from(
        dialog.current!.querySelectorAll<HTMLElement>(
          'button:not(:disabled):not([tabindex="-1"]), input:not(:disabled)',
        ),
      );
      const first = focusable[0],
        last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    if (
      ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) &&
      (!input || event.key.startsWith("Arrow"))
    ) {
      event.preventDefault();
      const index = enabled.findIndex((option) => option.value === current);
      const next =
        event.key === "Home" || (input && event.key === "ArrowDown")
          ? 0
          : event.key === "End" || (input && event.key === "ArrowUp")
            ? enabled.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + enabled.length) %
              enabled.length;
      focusOption(enabled[next]?.value);
    }
    if (input && event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  return createPortal(
    <dialog
      id={dialogId}
      ref={dialog}
      className="selection-sheet"
      aria-labelledby={`${id}-title`}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={keyboard}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="selection-sheet-header">
        <h2 id={`${id}-title`}>{label}を選択</h2>
        <button
          type="button"
          className="selection-close"
          aria-label="選択を閉じる"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {searchable && (
        <label className="selection-search">
          候補を検索
          <input
            type="search"
            value={query}
            autoComplete="off"
            enterKeyHint="done"
            onCompositionStart={() => {
              composingInput.current = true;
            }}
            onCompositionEnd={() => {
              composingInput.current = false;
            }}
            placeholder="名前やキーワードを入力"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      <p className="selection-count" aria-live="polite">
        {filtered.length}件の候補 · 候補を選ぶと反映されます
      </p>
      <div
        className="selection-options"
        role="listbox"
        aria-label={label}
        ref={list}
      >
        {filtered.map((option) => (
          <button
            key={option.value}
            type="button"
            role="option"
            aria-selected={option.value === value}
            aria-label={option.label}
            disabled={option.disabled}
            tabIndex={option.value === current ? 0 : -1}
            data-value={option.value}
            className="selection-option"
            onFocus={() => setActive(option.value)}
            onClick={() => onSelect(option.value)}
          >
            <span className="selection-option-content">
              {option.group && (
                <small className="selection-group">{option.group}</small>
              )}
              {renderOption ? renderOption(option) : option.label}
            </span>
            <span className="selection-check" aria-hidden="true">
              {option.value === value ? "✓" : ""}
            </span>
          </button>
        ))}
        {!filtered.length && (
          <p role="status" className="selection-empty">
            {emptyMessage}
          </p>
        )}
      </div>
      <div className="selection-sheet-footer">
        <button type="button" onClick={onClose}>
          キャンセル
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
