import type { ReactNode, SelectHTMLAttributes } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { SelectionSheet } from "./SelectionSheet";
import type { SelectionOption } from "./SelectionSheet";

/** Native form value/validation; a readable modal choice surface at every width. */
export function SelectControl({
  renderOption,
  searchable,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  renderOption?: (value: string) => ReactNode;
  searchable?: boolean;
}) {
  const native = useRef<HTMLSelectElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false),
    [invalid, setInvalid] = useState(false);
  const [selection, setSelection] = useState({
    value: "",
    text: "",
    label: "選択項目",
    options: [] as SelectionOption[],
  });
  const id = useId(),
    custom = !props.multiple && !(Number(props.size) > 1);
  const read = () => {
    const element = native.current;
    if (!element) return;
    const label =
      element.closest("label") ??
      (props.id
        ? document.querySelector<HTMLLabelElement>(
            `label[for="${CSS.escape(props.id)}"]`,
          )
        : null);
    const copy = label?.cloneNode(true) as HTMLElement | undefined;
    copy
      ?.querySelectorAll(".select-control")
      .forEach((element) => element.remove());
    setSelection({
      value: element.value,
      text: element.selectedOptions[0]?.textContent ?? "未選択",
      label:
        props["aria-label"] ||
        copy?.textContent?.trim() ||
        props.title ||
        "選択項目",
      options: Array.from(element.options).map((option) => ({
        value: option.value,
        label: option.label,
        disabled:
          option.disabled ||
          (option.parentElement instanceof HTMLOptGroupElement &&
            option.parentElement.disabled),
        group:
          option.parentElement instanceof HTMLOptGroupElement
            ? option.parentElement.label
            : undefined,
      })),
    });
  };
  useLayoutEffect(read, [
    props.value,
    props.defaultValue,
    props.children,
    custom,
  ]);
  useEffect(() => {
    const form = native.current?.form;
    const reset = () => {
      setInvalid(false);
      setOpen(false);
      queueMicrotask(() => {
        if (props.value !== undefined && !props.multiple && native.current)
          native.current.value = String(props.value);
        read();
      });
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [props.value, props.defaultValue, props.children]);
  const choose = (value: string) => {
    const element = native.current!;
    if (element.value === value) {
      setOpen(false);
      return;
    }
    Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    )!.set!.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
    setInvalid(!element.validity.valid);
    setOpen(false);
  };
  return (
    <span className="select-control" data-custom={custom || undefined}>
      <select
        {...props}
        id={custom ? undefined : props.id}
        ref={native}
        aria-hidden={custom || undefined}
        tabIndex={custom ? -1 : props.tabIndex}
        className={`${props.className ?? ""} ${custom ? "select-native-bridge" : ""}`}
        onFocus={(event) => {
          if (custom) trigger.current?.focus();
          else props.onFocus?.(event);
        }}
        onInvalid={(event) => {
          props.onInvalid?.(event);
          if (custom) {
            event.preventDefault();
            setInvalid(true);
            const first = event.currentTarget.form?.querySelector(
              "input:invalid, select:invalid, textarea:invalid",
            );
            if (!first || first === event.currentTarget) setOpen(true);
          }
        }}
        onChange={(event) => {
          read();
          setInvalid(!event.currentTarget.validity.valid);
          props.onChange?.(event);
        }}
      />
      {custom && (
        <button
          ref={trigger}
          id={props.id || id}
          type="button"
          role="combobox"
          data-selection-trigger
          aria-label={selection.label}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? `${id}-sheet` : undefined}
          aria-required={props.required || undefined}
          aria-invalid={props["aria-invalid"] || invalid || undefined}
          aria-describedby={
            [props["aria-describedby"], invalid ? `${id}-error` : ""]
              .filter(Boolean)
              .join(" ") || undefined
          }
          disabled={props.disabled}
          className="select-trigger"
          onClick={() => setOpen(true)}
          onKeyDown={(event) => {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          <span>{selection.text || "未選択"}</span>
          <span aria-hidden="true">⌄</span>
        </button>
      )}
      {selection.text.length > 16 && (
        <span className="select-value" aria-hidden="true">
          選択中：{selection.text}
        </span>
      )}
      {invalid && (
        <span id={`${id}-error`} className="selection-error" role="alert">
          項目を選択してください。
        </span>
      )}
      {open && custom && (
        <SelectionSheet
          dialogId={`${id}-sheet`}
          label={selection.label}
          value={selection.value}
          options={selection.options}
          searchable={searchable}
          renderOption={
            renderOption ? (option) => renderOption(option.value) : undefined
          }
          onClose={() => setOpen(false)}
          onSelect={choose}
        />
      )}
    </span>
  );
}
