import type {
  ButtonHTMLAttributes,
  DialogHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";
import { forwardRef, useId } from "react";
type Size = "default" | "compact";
export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "secondary" | "danger";
    size?: Size;
  }
>(function Button({ variant = "secondary", size = "default", ...props }, ref) {
  return (
    <button {...props} ref={ref} data-variant={variant} data-size={size} />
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
