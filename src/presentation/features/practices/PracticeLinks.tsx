import { useCallback, useEffect, useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { Button, Input } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
export function PracticeLinks({ practiceId }: { practiceId: string }) {
  const { rpc } = useServices();
  const [links, setLinks] = useState<StoredRecord[]>([]);
  const [url, setURL] = useState("");
  const [hours, setHours] = useState("72");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    async () =>
      setLinks(
        (await rpc("list_practice_join_links", {
          target: practiceId,
        })) as StoredRecord[],
      ),
    [rpc, practiceId],
  );
  useEffect(() => {
    void load().catch((e) => setError(userMessage(e)));
  }, [load]);
  const act = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="練習参加リンクの管理">
      <h3>承認済み会員向けの参加リンク</h3>
      <p>
        ログイン後に本人が明示参加します。会員承認や役割変更は行いません。リンクの期限は設定時間と練習開始の早い方までです。失効しても参加済みの人は外れません。
      </p>
      <label>
        リンクの有効時間
        <SelectControl
          value={hours}
          disabled={busy}
          onChange={(e) => setHours(e.target.value)}
        >
          {[24, 72, 168].map((h) => (
            <option key={h} value={h}>
              {h}時間
            </option>
          ))}
        </SelectControl>
      </label>
      <Button
        disabled={busy}
        onClick={() =>
          void act(async () => {
            const result = (await rpc("create_practice_join_link", {
              target: practiceId,
              hours: Number(hours),
            })) as { token: string };
            const link = new URL(location.origin + location.pathname);
            link.searchParams.set("practiceInvite", result.token);
            setURL(link.href);
          })
        }
      >
        参加リンクを発行
      </Button>
      {url && (
        <label>
          発行した参加リンク（この画面でのみ表示）
          <Input readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {links.map((l) => (
        <p key={l.id}>
          期限：{new Date(String(l.expires_at)).toLocaleString("ja-JP")} ·{" "}
          {l.revoked_at
            ? "失効済み"
            : Date.parse(String(l.expires_at)) <= Date.now()
              ? "期限切れ"
              : "有効"}
          {!l.revoked_at && (
            <Button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await rpc("revoke_practice_join_link", { target: l.id });
                  setURL("");
                })
              }
            >
              このリンクを失効
            </Button>
          )}
        </p>
      ))}
    </section>
  );
}
