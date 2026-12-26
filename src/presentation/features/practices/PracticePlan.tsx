import { useEffect, useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { Button } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import { useServices } from "../../ServicesContext";
import { userMessage } from "../../violationMessages";
import { practiceSubmission } from "./practiceSubmission";
export function PracticePlan({
  practice,
  user,
  rows,
  refresh,
  onStudies,
}: {
  practice: StoredRecord;
  user: string;
  rows: (table: string) => StoredRecord[];
  refresh: () => Promise<void>;
  onStudies: () => void;
}) {
  const { rpc } = useServices();
  const { plan, matched, message } = practiceSubmission(
    practice.id,
    user,
    rows,
  );
  const [used, setUsed] = useState(String(plan?.used_type_id ?? ""));
  const [opponent, setOpponent] = useState(
    String(plan?.opponent_type_id ?? ""),
  );
  const [baseRevision, setBaseRevision] = useState(Number(plan?.revision ?? 0));
  useEffect(() => {
    if (
      String(plan?.used_type_id ?? "") === used &&
      String(plan?.opponent_type_id ?? "") === opponent
    )
      setBaseRevision(Number(plan?.revision ?? 0));
  }, [
    plan?.revision,
    plan?.used_type_id,
    plan?.opponent_type_id,
    used,
    opponent,
  ]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const types = rows("deck_types").filter(
    (d) => d.environment_id === practice.environment_id,
  );
  const expired = Date.parse(String(practice.starts)) <= Date.now();
  const save = async (status: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await rpc("save_practice_plan", {
        target: practice.id,
        used_type: status === "cancelled" ? null : used || null,
        opponent_type: status === "cancelled" ? null : opponent || null,
        next_status: status,
        expected_revision: baseRevision,
      });
      if (status === "cancelled") {
        setUsed("");
        setOpponent("");
      }
      await refresh();
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="自分の参加予定">
      <h3>自分の使用・対面デッキ予定</h3>
      <p>
        予定は自分のみ・変更は練習開始まで。予定の取消で参加や座学の共有は取り消されません。
      </p>
      <p aria-live="polite">
        {plan?.status === "submitted"
          ? "予定を提出済み"
          : plan?.status === "cancelled"
            ? "予定を取消済み"
            : "予定は下書きです"}
      </p>
      <details
        className="practice-plan-fields"
        open={plan?.status !== "submitted"}
      >
        <summary>使用・対面の予定を変更</summary>
        {[
          { label: "使用デッキ予定", value: used, set: setUsed },
          { label: "対面デッキ予定", value: opponent, set: setOpponent },
        ].map((f) => (
          <label key={f.label}>
            {f.label}
            <SelectControl
              disabled={busy || expired}
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
            >
              <option value="">選択してください</option>
              {types.map((d) => (
                <option key={d.id} value={d.id}>
                  {String(d.name || d.family)}
                </option>
              ))}
            </SelectControl>
          </label>
        ))}
        {expired && <p>予定の提出・変更期限を過ぎています。</p>}
        <Button disabled={busy || expired} onClick={() => void save("draft")}>
          予定を下書き保存
        </Button>
        <Button
          variant="primary"
          disabled={busy || expired}
          onClick={() => void save("submitted")}
        >
          予定を提出
        </Button>
        <Button disabled={busy || !plan} onClick={() => void save("cancelled")}>
          予定を取り消す
        </Button>
      </details>
      {error && <p role="alert">{error}</p>}
      <p role="note">{message}</p>
      {!matched && (
        <Button onClick={onStudies}>座学を選んでこの回へ共有する</Button>
      )}
    </section>
  );
}
