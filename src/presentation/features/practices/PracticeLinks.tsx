import { useCallback, useEffect, useState, useId } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { Button, Input } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
export function PracticeLinks({ practiceId }: { practiceId: string }) {
  const { rpc } = useServices();
  const nameHelp = useId();
  const [links, setLinks] = useState<StoredRecord[]>([]);
  const [url, setURL] = useState("");
  const [name, setName] = useState("");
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
      <h3>練習会の参加リンク</h3>
      <p>
        リンクを持つ人は公開用の案内名・日時・場所をログイン前に確認できます。参加はログイン後に本人が明示します。会員承認や役割変更は行いません。リンクの期限は設定時間と練習開始の早い方までです。失効しても参加済みの人は外れません。
      </p>
      <label>
        公開用の案内名
        <Input
          aria-describedby={nameHelp}
          value={name}
          maxLength={120}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          placeholder="例：週末の練習会"
        />
      </label>
      <p className="muted" id={nameHelp}>
        リンクを知る人に表示されます。私的な戦略は書かないでください。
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
        disabled={busy || !name.trim()}
        onClick={() =>
          void act(async () => {
            const result = (await rpc("create_practice_invitation_link", {
              target: practiceId,
              hours: Number(hours),
              invitation_name: name.trim(),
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
