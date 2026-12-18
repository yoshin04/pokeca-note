import { useEffect, useLayoutEffect, useRef, useState } from "react";
const home = "座学ライブラリ";
function readRoute() {
  try {
    const [page, id] = location.hash
      .slice(2)
      .split("/")
      .map(decodeURIComponent);
    return { page: page || home, id: id || "" };
  } catch {
    return { page: home, id: "" };
  }
}
export function useNavigation() {
  const [route, setRoute] = useState(readRoute),
    dirty = useRef(false),
    index = useRef(Number(history.state?.pokecaIndex ?? 0)),
    skipping = useRef(false),
    scrolls = useRef(new Map<string, number>());
  const key = route.page + "/" + route.id;
  const clean = () => {
    dirty.current = false;
  };
  const allowed = () =>
    !dirty.current ||
    window.confirm("未保存の変更があります。保存せずに移動しますか？");
  const remember = () =>
    scrolls.current.set(
      key,
      window.innerWidth >= 1000
        ? window.scrollY
        : (document.querySelector("main")?.scrollTop ?? 0),
    );
  const navigate = (page: string, id = "", replace = false) => {
    if (!allowed()) return false;
    remember();
    clean();
    if (!replace) index.current++;
    history[replace ? "replaceState" : "pushState"](
      { pokecaIndex: index.current },
      "",
      `#/${encodeURIComponent(page)}/${encodeURIComponent(id)}`,
    );
    setRoute({ page, id });
    return true;
  };
  useEffect(() => {
    history.replaceState({ pokecaIndex: index.current }, "", location.href);
    const pop = () => {
      if (skipping.current) {
        skipping.current = false;
        return;
      }
      const next = Number(history.state?.pokecaIndex ?? 0);
      if (!allowed()) {
        skipping.current = true;
        history.go(index.current - next);
        return;
      }
      remember();
      index.current = next;
      clean();
      setRoute(readRoute());
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("beforeunload", unload);
    };
  }, [key]);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const main = document.querySelector("main");
      const y = scrolls.current.get(key) ?? 0;
      if (window.innerWidth >= 1000) window.scrollTo(0, y);
      else if (main) main.scrollTop = y;
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return {
    page: route.page,
    routeId: route.id,
    navigate,
    clean,
    markDirty: () => {
      dirty.current = true;
    },
  };
}
