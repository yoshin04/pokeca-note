import { useEffect, useRef, useState } from "react";
import type { ThreadCommentPage } from "../../../application/notifications/study-notifications";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
export function useNotificationComments(
  user: string,
  threadId: string | undefined,
  version: number,
) {
  const { threadComments } = useServices();
  const key = `${user}/${threadId}/${version}`;
  const [state, setState] = useState<
    ThreadCommentPage & { key: string; loading: boolean; error: string }
  >({ key: "", items: [], loading: false, error: "" });
  const generation = useRef(0),
    busy = useRef(false);
  useEffect(() => {
    const g = ++generation.current;
    busy.current = !!threadId;
    setState({ key, items: [], loading: !!threadId, error: "" });
    if (threadId)
      void threadComments({ threadId })
        .then((page) => {
          if (g === generation.current)
            setState({ key, ...page, loading: false, error: "" });
        })
        .catch((e) => {
          if (g === generation.current)
            setState({ key, items: [], loading: false, error: userMessage(e) });
        })
        .finally(() => {
          if (g === generation.current) busy.current = false;
        });
    return () => {
      generation.current++;
    };
  }, [key, threadId, threadComments]);
  const loadMore = async () => {
    if (!threadId || state.key !== key || !state.next || busy.current) return;
    const g = generation.current;
    busy.current = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const page = await threadComments({ threadId, before: state.next });
      if (g === generation.current)
        setState((s) => ({
          ...s,
          items: [
            ...new Map(
              [...s.items, ...page.items].map((c) => [c.id, c]),
            ).values(),
          ],
          next: page.next,
          loading: false,
          error: "",
        }));
    } catch (e) {
      if (g === generation.current)
        setState((s) => ({ ...s, loading: false, error: userMessage(e) }));
    } finally {
      if (g === generation.current) busy.current = false;
    }
  };
  return {
    items: state.key === key ? state.items : [],
    next: state.key === key ? state.next : undefined,
    loading: state.key !== key || state.loading,
    error: state.key === key ? state.error : "",
    loadMore,
  };
}
