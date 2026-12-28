import { useEffect, useState } from "react";
import { Button } from "../../../shared/ui/Controls";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
import {
  invitationPreview,
  invitationDate,
  type InvitationPreview,
} from "./invitationPreview";
export function PracticeJoinPrompt({
  token,
  canJoin = false,
  onJoined,
  onDismiss,
}: {
  token: string;
  canJoin?: boolean;
  onJoined: (id: string) => Promise<void>;
  onDismiss: () => void;
}) {
  const { rpc } = useServices();
  const [loaded, setLoaded] = useState<{
    token: string;
    info: InvitationPreview;
  }>();
  const info = loaded?.token === token ? loaded.info : undefined;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoaded(undefined);
    setError("");
    void rpc("practice_invitation_preview", { token })
      .then((data) => {
        const info = invitationPreview(data);
        if (active) setLoaded({ token, info });
      })
      .catch((e) => {
        if (active) setError(userMessage(e));
      });
    return () => {
      active = false;
    };
  }, [rpc, token, retry]);
  return (
    <section className="practice-invitation" aria-label="練習リンクから参加">
      <h2>{info?.title ?? "練習会への招待"}</h2>
      {info ? (
        <>
          <dl className="invitation-details">
            <dt>開始</dt>
            <dd>{invitationDate(info.starts)}</dd>
            <dt>終了</dt>
            <dd>{invitationDate(info.ends)}</dd>
            <dt>場所</dt>
            <dd>{info.location.trim() || "場所未定"}</dd>
          </dl>
          <p className="muted">日時は日本時間（Asia/Tokyo・UTC+09:00）です。</p>
          {canJoin ? (
            <>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  if (busy) return;
                  setBusy(true);
                  setError("");
                  void rpc("join_practice_link", { token })
                    .then(async (id) => {
                      await onJoined(String(id));
                    })
                    .catch((e) => setError(userMessage(e)))
                    .finally(() => setBusy(false));
                }}
              >
                この練習に参加する
              </Button>
            </>
          ) : (
            <p>参加するにはログインと会員承認が必要です。</p>
          )}
        </>
      ) : (
        !error && <p role="status">練習リンクを確認しています…</p>
      )}
      {error && <p role="alert">{error}</p>}
      {error && (
        <Button disabled={busy} onClick={() => setRetry(retry + 1)}>
          リンクを再確認
        </Button>
      )}
      <Button disabled={busy} onClick={onDismiss}>
        参加せず閉じる
      </Button>
    </section>
  );
}
