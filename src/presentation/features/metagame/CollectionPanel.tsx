import { useCallback, useEffect, useRef, useState } from "react";
import { useServices } from "../../ServicesContext";
import { Button, Form, Input } from "../../../shared/ui/Controls";
import type {
  CollectionState,
  CollectionCandidate,
} from "../../../domain/metagame/collection";
const reasons: Record<string, string> = {
  queue_expired: "取得予約の期限が切れました。必要なら再予約してください。",
  no_candidates: "取得対象の大会が見つかりませんでした。",
  classification_missing: "分類を取得できません",
  ranking_unknown: "順位を確認できません",
  regulation_unknown: "レギュレーションが未確定です",
  incomplete_results: "入賞結果が不足しています",
  event_conflict: "大会情報が一致しません",
  source_conflict: "出典間で順位・分類が一致しません",
  existing_conflict: "既存の結果と異なります",
  registration_failed: "登録に失敗しました",
  source_refused: "取得先がアクセスを拒否しました",
  robots_disallowed: "取得先のrobotsで禁止されています",
  fetch_timeout: "取得が時間切れになりました",
  response_too_large: "ページの容量上限を超えました",
  budget_exceeded: "取得上限に達しました。前回の成功分は保持されています。",
  page_limit: "ページ数上限に達しました",
  event_limit: "大会数上限に達しました",
  cards_unavailable: "カード構築を取得できませんでした（入賞結果は保持）",
  runner_unavailable: "取得処理を起動できませんでした",
  pagination_unsupported: "分割ページを確認できません",
  outside_window: "取得対象の期間外です",
};
const label = (s: string) =>
  ({
    queued: "取得予約済み",
    fetching: "取得中",
    review: "要確認",
    partial: "一部完了・要確認",
    completed: "完了",
    failed: "取得失敗",
    blocked: "実行停止",
    ready: "未登録の候補",
    incomplete: "情報不足",
    conflict: "重複衝突",
    registered: "登録済み",
    duplicate: "既登録・変更なし",
    supplemented: "出典・構築を補完",
  })[s] ?? s;
const stamp = (s?: string | null) =>
  s ? new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "なし";
export function CollectionPanel({
  onRegistered,
  active = true,
}: {
  onRegistered: () => void;
  active?: boolean;
}) {
  const services = useServices(),
    client = services.collection;
  const [state, setState] = useState<CollectionState>(),
    [run, setRun] = useState(""),
    [detail, setDetail] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [url, setURL] = useState(""),
    [busy, setBusy] = useState(false),
    [phase, setPhase] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const seq = useRef(0),
    inflight = useRef(false),
    request = useRef<{ key: string; id: string } | undefined>(undefined);
  const load = useCallback(async () => {
    const generation = ++seq.current;
    try {
      const next = await client.status(run || undefined);
      if (generation === seq.current) {
        setState(next);
        setError("");
      }
    } catch (e) {
      if (generation === seq.current)
        setError(e instanceof Error ? e.message : "更新状態を取得できません。");
    }
  }, [client, run]);
  useEffect(() => {
    if (active) void load();
    return () => {
      seq.current++;
    };
  }, [load, active]);
  const current = state?.runs.find((r) => r.id === (run || state.runs[0]?.id));
  const running = Boolean(
    current &&
    current.status === "fetching" &&
    Date.now() - Date.parse(current.created_at) < 20 * 60_000 &&
    (!current.lease_until || Date.parse(current.lease_until) > Date.now()),
  );
  useEffect(() => {
    if (!running || !active) return;
    const timer = window.setTimeout(() => void load(), 4000);
    return () => window.clearTimeout(timer);
  }, [state, running, load, active]);
  async function perform(key: string, fn: (id: string) => Promise<void>) {
    if (inflight.current) return;
    inflight.current = true;
    seq.current++;
    setBusy(true);
    setPhase(key.startsWith("confirm:") ? "register" : "queue");
    setError("");
    setNotice("");
    if (request.current?.key !== key)
      request.current = { key, id: services.localId() };
    try {
      await fn(request.current.id);
      request.current = undefined;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "処理に失敗しました。入力は保持されています。",
      );
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }
  function enqueue(retry?: string) {
    void perform("enqueue:" + url + ":" + retry, async (id) => {
      const result = await client.enqueue(
        id,
        retry ? undefined : url || undefined,
        retry,
      );
      setRun(result.run);
      setDetail("");
      setSelected([]);
      setNotice("取得を予約しました。登録はまだ行っていません。");
      if (result.run === run) await load();
    });
  }
  const candidate = state?.candidates.find((c) => c.id === detail),
    ready =
      state?.candidates.filter(
        (c) =>
          selected.includes(c.id) && c.status === "ready" && !c.issues.length,
      ) ?? [];
  const count = ready.reduce((n, c) => n + c.payload.results.length, 0);
  const workerFresh = Boolean(
    state?.runtime?.last_seen &&
    Date.now() - Date.parse(state.runtime.last_seen) < 36 * 3600000,
  );
  const delayed =
    state?.lastSuccess &&
    Date.now() - Date.parse(state.lastSuccess) > 48 * 3600000;
  function sources(c: CollectionCandidate) {
    return [
      ...new Set(c.payload.results.flatMap((r) => r.sources.map((s) => s.url))),
    ];
  }
  return (
    <section aria-label="データ更新" className="collection-panel">
      <h3>データ更新</h3>
      {state?.simulation && (
        <p className="muted">架空デモでは予約後すぐに候補を表示します。</p>
      )}
      <p role="status">
        {busy
          ? phase === "register"
            ? "登録中…"
            : "予約中…"
          : running
            ? label(current!.status)
            : current && current.status === "fetching"
              ? "更新が停止しています"
              : state?.automationConfigured
                ? current
                  ? label(current.status)
                  : "実行履歴はありません"
                : "自動取得は未設定・停止中です"}
      </p>
      {state && (
        <p className="muted">
          最終登録成功 {stamp(state.lastSuccess)}
          {delayed ? " · 更新が遅れています" : ""}
          {state.runtime?.enabled &&
          workerFresh &&
          state.runtime.next_planned &&
          Date.parse(state.runtime.next_planned) > Date.now()
            ? ` · 次回予定 ${stamp(state.runtime.next_planned)}`
            : ""}
        </p>
      )}
      {current?.status === "queued" && (
        <p>次回の定期更新で処理します。予定時刻は前後する場合があります。</p>
      )}
      {current && (
        <p>
          登録 {current.summary?.registered ?? 0}件 / 既登録{" "}
          {current.summary?.duplicates ?? 0}件 / 要確認{" "}
          {current.summary?.review ??
            state?.candidates.filter((c) =>
              ["ready", "incomplete", "conflict"].includes(c.status),
            ).length ??
            0}
          大会 / 取得失敗 {current.failures.length}件
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <Button disabled={busy} onClick={() => void load()}>
            状態を再読込
          </Button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!state && !error && <p>状態を読み込んでいます…</p>}
      {state && (
        <>
          {state.runs.length > 1 && (
            <label>
              実行履歴
              <select
                value={run || state.runs[0].id}
                disabled={busy}
                onChange={(e) => {
                  setRun(e.target.value);
                  setDetail("");
                  setSelected([]);
                }}
              >
                {state.runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {stamp(r.created_at)} · {label(r.status)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {state.candidates.length > 0 && (
            <div
              className={"collection-review " + (candidate ? "has-detail" : "")}
            >
              <div className="collection-candidates">
                <h4>大会を確認</h4>
                {state.candidates.map((c) => (
                  <div key={c.id} className="collection-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.includes(c.id)}
                        disabled={
                          busy || c.status !== "ready" || c.issues.length > 0
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, c.id]
                              : selected.filter((id) => id !== c.id),
                          )
                        }
                      />
                      <span>
                        {c.label}
                        <small>
                          {c.payload.date} · {label(c.status)} ·{" "}
                          {c.payload.results.length}件
                        </small>
                      </span>
                    </label>
                    <Button
                      aria-pressed={detail === c.id}
                      onClick={() => setDetail(c.id)}
                    >
                      詳細を見る
                    </Button>
                  </div>
                ))}
              </div>
              {candidate && (
                <section
                  className="collection-detail"
                  aria-label="大会の抽出候補"
                >
                  <Button onClick={() => setDetail("")}>大会一覧へ戻る</Button>
                  <h4>{candidate.label}</h4>
                  <p>
                    {candidate.payload.date} · {candidate.payload.format} ·{" "}
                    {candidate.payload.regulation || "レギュレーション未確定"} ·{" "}
                    {candidate.payload.coverage}
                  </p>
                  <p>
                    構築取得{" "}
                    {candidate.cardLists ??
                      candidate.payload.results.filter((r) => r.cards !== null)
                        .length}
                    /{candidate.payload.results.length}
                    件。未取得は採用率集計に含めません。
                  </p>
                  {candidate.issues.map((code) => (
                    <p key={code}>
                      {reasons[code] ??
                        "構造を確認できないため登録できません。"}
                    </p>
                  ))}
                  {sources(candidate).map((u) => (
                    <p key={u}>
                      <a href={u} target="_blank" rel="noopener noreferrer">
                        出典ページを開く
                      </a>
                    </p>
                  ))}
                  <details>
                    <summary>
                      入賞結果・分類raw（{candidate.payload.results.length}件）
                    </summary>
                    <div className="metagame-table-wrap">
                      <table className="metagame-table">
                        <thead>
                          <tr>
                            <th>順位 / deckID</th>
                            <th>分類・出典の記載</th>
                          </tr>
                        </thead>
                        <tbody>
                          {candidate.payload.results.map((r) => (
                            <tr key={r.key}>
                              <td>
                                {r.rank || "未確定"}位<br />
                                {r.deckId}
                              </td>
                              <td>
                                {r.family || "分類未取得"}
                                {candidate.differences
                                  ?.filter((d) => d.deckId === r.deckId)
                                  .map((d) => (
                                    <small key={d.deckId}>
                                      既存：{d.beforeRank}位 / {d.beforeFamily}
                                      {d.cardsChanged
                                        ? " · 構築内容も異なります"
                                        : ""}
                                    </small>
                                  ))}
                                {r.sources.map((s) => (
                                  <small key={s.url}>
                                    {s.rawClassification || "分類の記載なし"}
                                  </small>
                                ))}
                                {candidate.previous?.results.some(
                                  (old) =>
                                    old.deckId === r.deckId &&
                                    (old.rank !== r.rank ||
                                      old.family !== r.family ||
                                      (old.cards &&
                                        r.cards &&
                                        JSON.stringify(old.cards) !==
                                          JSON.stringify(r.cards))),
                                ) && (
                                  <strong>既存と異なる内容があります</strong>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </section>
              )}
            </div>
          )}
          {ready.length > 0 && (
            <div className="collection-confirm">
              <p>
                選択した{ready.length}大会・{count}
                件を環境の公開集計へ反映します。既登録の同じ結果は増えません。
              </p>
              <Button
                variant="primary"
                disabled={busy || running}
                onClick={() =>
                  void perform(
                    "confirm:" +
                      current?.id +
                      ":" +
                      ready
                        .map((c) => c.id)
                        .sort()
                        .join(","),
                    async (id) => {
                      const result = await client.confirm(
                        current!.id,
                        ready.map((c) => c.id),
                        id,
                      );
                      if (result.status !== "success") {
                        await load();
                        throw Error(
                          "既存と異なる内容のため反映しませんでした。候補を確認してください。",
                        );
                      }
                      setSelected([]);
                      setNotice("登録は完了しました。");
                      onRegistered();
                      try {
                        await load();
                      } catch {
                        setError(
                          "登録は完了しました。表示の再読込が必要です。",
                        );
                      }
                    },
                  )
                }
              >
                確認して登録
              </Button>
            </div>
          )}
          {current?.failures.length ? (
            <details>
              <summary>
                取得できなかった箇所（{current.failures.length}件）
              </summary>
              {current.failures.map((f, i) => (
                <p key={i}>
                  {reasons[f.reason] ??
                    "取得・解析に失敗しました。前回成功分は保持されています。"}
                  {f.url && (
                    <>
                      {" "}
                      <a href={f.url} target="_blank" rel="noopener noreferrer">
                        出典
                      </a>
                    </>
                  )}
                </p>
              ))}
              {!running &&
                state.candidates.some((c) =>
                  ["ready", "incomplete", "conflict"].includes(c.status),
                ) && (
                  <Button
                    disabled={busy || !state.manualConfigured}
                    onClick={() => enqueue(current.id)}
                  >
                    失敗分を再予約
                  </Button>
                )}
            </details>
          ) : null}
          {!running &&
            !state.candidates.some((c) =>
              ["ready", "incomplete", "conflict"].includes(c.status),
            ) && (
              <Button
                disabled={busy || !state.manualConfigured}
                onClick={() =>
                  enqueue(current?.failures.length ? current.id : undefined)
                }
              >
                {current?.failures.length
                  ? "失敗分を再予約"
                  : "全体の取得を予約"}
              </Button>
            )}
          <details>
            <summary>URLで取得予約</summary>
            <Form
              onSubmit={(e) => {
                e.preventDefault();
                enqueue();
              }}
            >
              <label>
                大会ページURL
                <Input
                  type="url"
                  value={url}
                  onChange={(e) => setURL(e.target.value)}
                  required
                  disabled={busy || running}
                  placeholder="https://pokekameshi.com/cityleague20261227/"
                />
              </label>
              <p className="muted">
                ポケカブック・ポケカ飯の大会ページに対応。次回の定期更新で処理後、未登録の候補を確認できます。予定時刻は前後する場合があります。
              </p>
              <Button
                type="submit"
                disabled={busy || running || !state.manualConfigured}
              >
                取得を予約
              </Button>
            </Form>
          </details>
          {!state.manualConfigured && (
            <p>実行設定が完了するまで取得操作は利用できません。</p>
          )}
        </>
      )}
    </section>
  );
}
