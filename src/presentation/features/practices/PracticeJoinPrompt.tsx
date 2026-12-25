import { useEffect, useState } from "react";
import { Button } from "../../../shared/ui/Controls";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
import type { StoredRecord } from "../../../application/records/stored-record";
export function PracticeJoinPrompt({
  token,
  onJoined,
  onDismiss,
}: {
  token: string;
  onJoined: (id: string) => Promise<void>;
  onDismiss: () => void;
}) {
  const { rpc } = useServices();
  const [info, setInfo] = useState<StoredRecord>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setInfo(undefined);
    setError("");
    void rpc("practice_join_link_info", { token })
      .then((data) => {
        if (active) setInfo(data as StoredRecord);
      })
      .catch((e) => {
        if (active) setError(userMessage(e));
      });
    return () => {
      active = false;
    };
  }, [rpc, token, retry]);
  return (
    <section aria-label="練習リンクから参加">
      <h2>練習リンクから参加</h2>
      {info ? (
        <>
          <h3>{String(info.title)}</h3>
          <p>
            使用・対面デッキを選び、対応する座学をこの回へ提出してください。未提出でも参加できます。参加しても会員の役割は変わりません。
          </p>
          <Button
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
