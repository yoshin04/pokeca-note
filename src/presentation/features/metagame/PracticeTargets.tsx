import { useEffect, useState } from "react";
import { useServices } from "../../ServicesContext";
import { Button } from "../../../shared/ui/Controls";
import type { StoredRecord } from "../../../application/records/stored-record";
export function PracticeTargets({ practiceId }: { practiceId: string }) {
  const { rpc } = useServices();
  const [items, setItems] = useState<StoredRecord[]>(),
    [error, setError] = useState(false),
    [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    void rpc("my_metagame_practice_targets", { target: practiceId })
      .then((value) => {
        if (live) {
          if (!Array.isArray(value)) throw Error("invalid response");
          setItems(value as StoredRecord[]);
          setError(false);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [rpc, practiceId, reload]);
  if (error)
    return (
      <details className="metagame-targets">
        <summary>環境からの練習候補</summary>
        <p role="alert">
          候補を取得できません。時間をおいて再読込してください。
        </p>
        <Button onClick={() => setReload((n) => n + 1)}>再読込</Button>
      </details>
    );
  if (!items?.length) return null;
  return (
    <section className="metagame-targets">
      <h3>自分の環境練習候補</h3>
      {items.map((item) => (
        <div key={item.id}>
          <b>
            {String(item.family)} {String(item.variant)}
          </b>
          <p>
            {String((item.evidence as Record<string, unknown>).from)}〜
            {String((item.evidence as Record<string, unknown>).to)}
            の収集結果を根拠に追加
          </p>
        </div>
      ))}
      <p className="muted">
        本人だけの候補です。参加者全員の提出予定は変更していません。
      </p>
    </section>
  );
}
