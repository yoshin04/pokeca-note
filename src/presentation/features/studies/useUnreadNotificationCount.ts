import { useEffect, useState } from "react";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
export function useUnreadNotificationCount(
  userId: string,
  refreshVersion: number,
) {
  const { unreadNotificationCount } = useServices();
  const [revision, setRevision] = useState(0);
  const key = `${userId}/${refreshVersion}/${revision}`;
  const [state, setState] = useState<{
    key: string;
    count?: number;
    loading: boolean;
    error: string;
  }>({ key: "", loading: true, error: "" });
  useEffect(() => {
    if (!userId) {
      setState({ key, loading: false, error: "" });
      return;
    }
    let active = true;
    setState({ key, loading: true, error: "" });
    void unreadNotificationCount(userId)
      .then((count) => {
        if (!Number.isInteger(count) || count < 0 || count > 100)
          throw Error("未読件数を取得できませんでした");
        if (active) setState({ key, count, loading: false, error: "" });
      })
      .catch((error) => {
        if (active)
          setState({ key, loading: false, error: userMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [key, unreadNotificationCount, userId]);
  useEffect(() => {
    const refresh = () => setRevision((v) => v + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("pokeca-notifications-refresh", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pokeca-notifications-refresh", refresh);
    };
  }, []);
  return state.key === key
    ? state
    : { key, count: undefined, loading: true, error: "" };
}
