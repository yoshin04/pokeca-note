import type {
  ButtonHTMLAttributes,
  FormHTMLAttributes,
  DialogHTMLAttributes,
  HTMLAttributes,
  DetailsHTMLAttributes,
  KeyboardEvent,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";
import { createContext, useContext, forwardRef, useId, useRef } from "react";
export const ActionPending = createContext(false);
type Size = "default" | "compact";
export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "secondary" | "danger";
    size?: Size;
  }
>(function Button(
  { variant = "secondary", size = "default", type = "button", ...props },
  ref,
) {
  const pending = useContext(ActionPending);
  return (
    <button
      {...props}
      type={type}
      disabled={props.disabled || pending}
      aria-busy={pending || undefined}
      ref={ref}
      data-variant={variant}
      data-size={size}
    />
  );
});
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(function Input({ invalid, ...props }, ref) {
  return (
    <input
      {...props}
      ref={ref}
      aria-invalid={invalid || props["aria-invalid"]}
    />
  );
});
export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ invalid, ...props }, ref) {
  return (
    <textarea
      {...props}
      ref={ref}
      aria-invalid={invalid || props["aria-invalid"]}
    />
  );
});
export function Badge({
  tone = "neutral",
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "success" | "warning" | "danger";
}) {
  return <span {...props} data-tone={tone} />;
}
/** Field owns label/error associations; render the native control with these accessibility props. */
export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? id + "-error" : undefined,
      })}
      {error && (
        <p id={id + "-error"} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
/** Native dialog: callers control showModal/close and focus restoration through its ref. */
export const Dialog = forwardRef<
  HTMLDialogElement,
  DialogHTMLAttributes<HTMLDialogElement>
>(function Dialog(props, ref) {
  return <dialog {...props} ref={ref} />;
});

/** Only explicit submit controls may submit; Enter in editable text never saves. */
export const Form = forwardRef<
  HTMLFormElement,
  FormHTMLAttributes<HTMLFormElement>
>(function Form(
  {
    onSubmit,
    onKeyDown,
    onClickCapture,
    onCompositionStart,
    onCompositionEnd,
    ...props
  },
  ref,
) {
  const activated = useRef(false);
  const composing = useRef(false);
  const implicitKey = useRef(false);
  const suppressEnter = (event: KeyboardEvent<HTMLFormElement>) => {
    const target = event.target as HTMLElement;
    if (
      event.key === "Enter" &&
      target.closest('button[type="submit"]') &&
      (composing.current ||
        event.nativeEvent.isComposing ||
        event.nativeEvent.keyCode === 229)
    )
      event.preventDefault();
  };
  return (
    <form
      {...props}
      ref={ref}
      onCompositionStart={(event) => {
        composing.current = true;
        onCompositionStart?.(event);
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        onCompositionEnd?.(event);
      }}
      onClickCapture={(event) => {
        const button = (event.target as HTMLElement).closest(
          'button[type="submit"]',
        );
        activated.current = Boolean(
          button &&
          !composing.current &&
          (!implicitKey.current ||
            event.detail > 0 ||
            document.activeElement === button ||
            !event.isTrusted),
        );
        setTimeout(() => {
          activated.current = false;
        }, 0);
        onClickCapture?.(event);
      }}
      onKeyDown={(event) => {
        suppressEnter(event);
        const target = event.target as HTMLElement;
        if (
          (event.key === "Enter" || event.nativeEvent.keyCode === 229) &&
          target.matches(
            "input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio])",
          )
        ) {
          implicitKey.current = true;
          setTimeout(() => {
            implicitKey.current = false;
          }, 0);
          // Prevent implicit submit, including browsers reporting IME confirmation as 229.
          // Composition text remains managed by the IME; no save is dispatched.
          if (
            !event.nativeEvent.isComposing &&
            event.nativeEvent.keyCode !== 229
          )
            event.preventDefault();
        }
        onKeyDown?.(event);
      }}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const explicit = activated.current;
        activated.current = false;
        if (
          !explicit ||
          !(submitter instanceof HTMLButtonElement) ||
          submitter.type !== "submit" ||
          submitter.form !== event.currentTarget
        ) {
          event.preventDefault();
          return;
        }
        onSubmit?.(event);
      }}
    />
  );
});

/** Optional controls stay mounted; reveal invalid fields before native validation focuses them. */
export function Disclosure({
  onInvalidCapture,
  ...props
}: DetailsHTMLAttributes<HTMLDetailsElement>) {
  return (
    <details
      {...props}
      onInvalidCapture={(event) => {
        event.currentTarget.open = true;
        onInvalidCapture?.(event);
      }}
    />
  );
}
