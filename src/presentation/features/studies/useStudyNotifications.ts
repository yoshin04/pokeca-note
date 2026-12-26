import { useEffect, useRef, useState } from "react";
import type { NotificationPage } from "../../../application/notifications/study-notifications";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
export function useStudyNotifications(
  userId: string,
  onlyUnread: boolean,
  refreshVersion: number,
) {
  const { studyNotifications } = useServices();
  const [revision, setRevision] = useState(0);
  const key = `${userId}/${onlyUnread}/${refreshVersion}/${revision}`;
  const [state, setState] = useState<
    NotificationPage & { key: string; loading: boolean; error: string }
  >({ key: "", items: [], loading: true, error: "" });
  const generation = useRef(0),
    inFlight = useRef(false);
  useEffect(() => {
    const request = ++generation.current;
    inFlight.current = true;
    setState({ key, items: [], loading: true, error: "" });
    void studyNotifications({ userId, onlyUnread })
      .then((page) => {
        if (generation.current === request)
          setState({ key, ...page, loading: false, error: "" });
      })
      .catch((error) => {
        if (generation.current === request)
          setState({
            key,
            items: [],
            loading: false,
            error: userMessage(error),
          });
      })
      .finally(() => {
        if (generation.current === request) inFlight.current = false;
      });
    return () => {
      generation.current++;
    };
  }, [key, studyNotifications, userId, onlyUnread]);
  useEffect(() => {
    const focus = () => setRevision((v) => v + 1);
    window.addEventListener("focus", focus);
    window.addEventListener("pokeca-notifications-refresh", focus);
    return () => {
      window.removeEventListener("focus", focus);
      window.removeEventListener("pokeca-notifications-refresh", focus);
    };
  }, []);
  const loadMore = async () => {
    if (state.key !== key || !state.next || inFlight.current) return;
    const request = generation.current;
    inFlight.current = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const page = await studyNotifications({
        userId,
        onlyUnread,
        before: state.next,
      });
      if (generation.current === request)
        setState((s) => ({
          ...s,
          items: [
            ...new Map(
              [...s.items, ...page.items].map((n) => [n.id, n]),
            ).values(),
          ],
          next: page.next,
          loading: false,
          error: "",
        }));
    } catch (error) {
      if (generation.current === request)
        setState((s) => ({ ...s, loading: false, error: userMessage(error) }));
    } finally {
      if (generation.current === request) inFlight.current = false;
    }
  };
  return {
    items: state.key === key ? state.items : [],
    next: state.key === key ? state.next : undefined,
    loading: state.key !== key || state.loading,
    error: state.key === key ? state.error : "",
    reload: () =>
      window.dispatchEvent(new Event("pokeca-notifications-refresh")),
    loadMore,
  };
}
