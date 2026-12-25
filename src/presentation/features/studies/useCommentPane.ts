import { useCallback, useEffect, useRef, useState } from "react";

/** One DOM tree keeps unsent inputs when the sheet closes or the viewport changes. */
export function useCommentPane() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [mobile, setMobile] = useState(
    () => matchMedia("(max-width: 999px)").matches,
  );
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const media = matchMedia("(max-width: 999px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const element = dialog.current!;
    if (element.open) element.close();
    if (!mobile) {
      element.show();
      return () => element.close();
    }
    if (!opened) return;
    const previous = document.activeElement;
    if (previous instanceof HTMLElement && !element.contains(previous))
      opener.current = previous;
    const main = document.querySelector("main");
    const oldOverflow = main?.style.overflow ?? "";
    const oldBodyOverflow = document.body.style.overflow;
    if (main) main.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    element.showModal();
    const resize = () => {
      const viewport = window.visualViewport;
      element.style.setProperty(
        "--comment-height",
        `${viewport?.height ?? innerHeight}px`,
      );
      element.style.setProperty(
        "--comment-top",
        `${viewport?.offsetTop ?? 0}px`,
      );
    };
    resize();
    window.visualViewport?.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    // A sheet consumes one history entry; browser Back closes it before leaving the study.
    history.pushState(
      { ...history.state, commentSheet: true },
      "",
      location.href,
    );
    let popped = false;
    const back = (event: PopStateEvent) => {
      popped = true;
      event.stopImmediatePropagation();
      setOpened(false);
    };
    window.addEventListener("popstate", back, true);
    return () => {
      element.close();
      window.removeEventListener("popstate", back, true);
      if (!popped && history.state?.commentSheet) history.back();
      window.visualViewport?.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
      if (main) main.style.overflow = oldOverflow;
      document.body.style.overflow = oldBodyOverflow;
      const returnTo = opener.current?.isConnected
        ? opener.current
        : document.querySelector<HTMLElement>(".study-reading-body .tiptap");
      returnTo?.focus({ preventScroll: true });
    };
  }, [mobile, opened]);
  const open = useCallback(() => setOpened(true), []);
  const close = useCallback(() => setOpened(false), []);
  return { dialog, mobile, open, close };
}
