import type { SelectHTMLAttributes } from "react";
import { useEffect, useRef, useState } from "react";
/** Native select with a wrapping copy of long values, which native collapsed selects cannot wrap. */
export function SelectControl(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const ref = useRef<HTMLSelectElement>(null),
    [text, setText] = useState("");
  const read = () => {
    const el = ref.current;
    setText(el?.selectedOptions[0]?.textContent ?? "");
  };
  useEffect(read, [props.value, props.defaultValue, props.children]);
  return (
    <>
      <select
        {...props}
        ref={ref}
        onChange={(e) => {
          setText(e.currentTarget.selectedOptions[0]?.textContent ?? "");
          props.onChange?.(e);
        }}
      />
      {text.length > 16 && (
        <span className="select-value" aria-hidden="true">
          選択中：{text}
        </span>
      )}
    </>
  );
}
