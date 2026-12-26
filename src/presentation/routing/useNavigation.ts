import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { parseRoute, routeHash } from "./routes";
function readRoute() {
  return parseRoute(location.hash);
}
export function useNavigation() {
  const [route, setRoute] = useState(readRoute),
    dirty = useRef(false),
    index = useRef(Number(history.state?.pokecaIndex ?? 0)),
    skipping = useRef(false),
    scrolls = useRef(new Map<string, number>());
  const key = route.page + "/" + route.id + "/" + (route.practiceId ?? "");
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
  const navigate = (
    page: string,
    id = "",
    replace = false,
    practiceId = "",
  ) => {
    if (!allowed()) return false;
    remember();
    clean();
    if (!replace) index.current++;
    history[replace ? "replaceState" : "pushState"](
      { pokecaIndex: index.current },
      "",
      routeHash(page, id, practiceId),
    );
    setRoute(parseRoute(routeHash(page, id, practiceId)));
    return true;
  };
  useEffect(() => {
    history.replaceState(
      { ...history.state, pokecaIndex: index.current },
      "",
      location.pathname +
        location.search +
        routeHash(route.page, route.id, route.practiceId),
    );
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
      const nextRoute = readRoute();
      history.replaceState(
        { ...history.state },
        "",
        location.pathname +
          location.search +
          routeHash(nextRoute.page, nextRoute.id, nextRoute.practiceId),
      );
      setRoute(nextRoute);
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
    practiceId: route.practiceId ?? "",
    navigate,
    clean,
    markDirty: () => {
      dirty.current = true;
    },
  };
}
