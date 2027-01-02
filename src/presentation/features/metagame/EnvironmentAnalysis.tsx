import { Dashboard, chartColors, chartGlyphs, chartDashes } from "./Dashboard";
import { CollectionPanel } from "./CollectionPanel";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  aggregate,
  adoption,
  comparison,
  diffLists,
  percent,
  points,
  previousWindow,
  referenceThresholds,
  type Event,
  type Window,
} from "../../../domain/metagame/metagame";
import type { AppController } from "../../hooks/useAppController";
import type { StoredRecord } from "../../../application/records/stored-record";
import { useServices } from "../../ServicesContext";
import { Button, Form, Input, Textarea } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
import "./metagame.css";
type Snapshot = {
  events: Event[];
  lastSuccess: string | null;
  lastFailure: string | null;
  truncated: boolean;
  history: {
    id: string;
    status: string;
    error_code?: string;
    created_at: string;
  }[];
};
type Props = {
  model: Pick<
    AppController,
    | "rpc"
    | "role"
    | "user"
    | "rows"
    | "current"
    | "open"
    | "setPage"
    | "saveStudy"
    | "refresh"
  >;
};
const shift = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const time = (s: string | null) =>
  s ? new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "なし";
function TrendPlot({ children }: { children: (width: number) => ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(660);
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="metagame-chart" ref={container}>
      {children(width)}
    </div>
  );
}
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const old = document.activeElement as HTMLElement | null;
    ref.current!.showModal();
    return () => {
      ref.current?.close();
      old?.focus();
    };
  }, []);
  return (
    <dialog
      className="metagame-dialog"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="metagame-dialog-head">
        <h2>{title}</h2>
        <Button autoFocus onClick={onClose} aria-label="閉じる">
          閉じる
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export function EnvironmentAnalysis({ model }: Props) {
  const { rpc, role, user, rows, open, setPage, saveStudy, refresh } = model;
  const services = useServices();
  const [snapshot, setSnapshot] = useState<Snapshot>(),
    [targets, setTargets] = useState<StoredRecord[]>([]),
    [fetchError, setFetchError] = useState(""),
    [targetError, setTargetError] = useState(""),
    [fetching, setFetching] = useState(false),
    [reload, setReload] = useState(0);
  const [period, setPeriod] = useState(7),
    [end, setEnd] = useState(""),
    [format, setFormat] = useState(""),
    [reg, setReg] = useState(""),
    [coverage, setCoverage] = useState(""),
    [family, setFamily] = useState(""),
    [detailTab, setDetailTab] = useState("types"),
    [variant, setVariant] = useState<string>(),
    [weeks, setWeeks] = useState(6),
    [series, setSeries] = useState<string[] | null>(null),
    [scope, setScope] = useState("all"),
    [point, setPoint] = useState("");
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [dialog, setDialog] = useState(""),
    [csv, setCSV] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState<{ text: string; error: boolean }>(),
    [practice, setPractice] = useState(""),
    [noteEnvironment, setNoteEnvironment] = useState("");
  const targetRevision = useRef(0);
  const action = useRef(false),
    request = useRef<{ text: string; id: string } | undefined>(undefined),
    noteRequest = useRef<
      { key: string; id: string; request: string } | undefined
    >(undefined);
  useEffect(() => {
    let cancelled = false;
    const revision = targetRevision.current;
    setFetching(true);
    void Promise.allSettled([
      rpc("metagame_snapshot", {}),
      rpc("my_metagame_practice_targets", {}),
    ]).then(([data, target]) => {
      if (cancelled) return;
      if (
        data.status === "fulfilled" &&
        data.value &&
        Array.isArray((data.value as Snapshot).events)
      ) {
        setSnapshot(data.value as Snapshot);
        setFetchError("");
      } else
        setFetchError(
          "環境データを取得できません。時間をおいて再読込してください。",
        );
      if (revision === targetRevision.current) {
        if (target.status === "fulfilled" && Array.isArray(target.value)) {
          setTargets(target.value as StoredRecord[]);
          setTargetError("");
        } else setTargetError("練習候補の保存状態を取得できません。");
      }
      setFetching(false);
    });
    return () => {
      cancelled = true;
    };
  }, [rpc, user, reload]);
  async function perform(fn: () => Promise<void>) {
    if (action.current) return;
    action.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      await fn();
    } catch (e) {
      setNotice({
        error: true,
        text:
          e instanceof Error
            ? e.message
            : "操作に失敗しました。入力を保持しています。",
      });
    } finally {
      action.current = false;
      setBusy(false);
    }
  }
  const events = snapshot?.events ?? [];
  const completeFrom =
    snapshot?.truncated && events.length
      ? shift(events.map((e) => e.date).sort()[0], 1)
      : undefined;
  const formats = [...new Set(events.map((e) => e.format))],
    f = formats.includes(format) ? format : (formats[0] ?? "スタンダード");
  const regs = [
      ...new Set(events.filter((e) => e.format === f).map((e) => e.regulation)),
    ],
    r = regs.includes(reg) ? reg : (regs[0] ?? "指定なし");
  const coverages = [
      ...new Set(
        events
          .filter((e) => e.format === f && e.regulation === r)
          .map((e) => e.coverage),
      ),
    ],
    c = coverages.includes(coverage)
      ? coverage
      : (coverages[0] ?? "提供された入賞結果");
  const to =
    end ||
    events
      .map((e) => e.date)
      .filter((d) => d <= today())
      .sort()
      .at(-1) ||
    today();
  const w: Window = {
    completeFrom,
    from: shift(to, 1 - period),
    to,
    format: f,
    regulation: r,
    coverage: c,
  };
  const data = comparison(events, w),
    previous = previousWindow(w);
  const recommendation = data.groups
    .filter((g) => g.delta !== null && g.delta >= 2)
    .sort((a, b) => b.delta! - a.delta!)[0];
  const selectedFamily = family || recommendation?.family || "";
  const scoped = aggregate(events, w, selectedFamily),
    oldScoped = aggregate(events, previous, selectedFamily);
  const variants = [
    ...new Set([...scoped.rows, ...oldScoped.rows].map((r) => r.variant)),
  ];
  const selectedVariant =
    variant !== undefined && variants.includes(variant)
      ? variant
      : (variants[0] ?? "");
  const cards = adoption(events, w, selectedFamily, selectedVariant);
  const beforeList = cards.before.complete[0],
    nowList = cards.now.complete[0];
  const difference =
    beforeList && nowList ? diffLists(beforeList.cards!, nowList.cards!) : null;
  const futurePractices = rows("practices")
    .filter(
      (p) =>
        Date.parse(String(p.starts)) >= Date.now() &&
        rows("participants").some(
          (s) => s.practice_id === p.id && s.user_id === user,
        ),
    )
    .sort((a, b) => String(a.starts).localeCompare(String(b.starts)));
  const practiceId = futurePractices.some((p) => p.id === practice)
    ? practice
    : String(futurePractices[0]?.id ?? "");
  const already = targets.find(
    (t) =>
      t.practice_id === practiceId &&
      t.family === selectedFamily &&
      t.variant === "",
  );
  const lastFailed = Boolean(
    snapshot?.lastFailure &&
    (!snapshot.lastSuccess || snapshot.lastFailure > snapshot.lastSuccess),
  );
  const fact = !data.current.available
    ? "表示上限にかかる期間のため集計・比較できません。"
    : selectedFamily
      ? `${w.from}〜${w.to}、${f}・${r}・${c}の収集対象${data.current.total}件中、${selectedFamily}は${scoped.rows.length}件（${percent(data.current.total ? (scoped.rows.length / data.current.total) * 100 : null)}）。${data.previous.total ? `前期間${oldScoped.rows.length}/${data.previous.total}件との比較は` : "前期間の比較データなし · "}${points(data.previousObserved && data.currentObserved ? (scoped.rows.length / data.current.total) * 100 - (oldScoped.rows.length / data.previous.total) * 100 : null)}。`
      : "比較できる結果がありません。";
  const hypothesis =
    "収集対象の変化が対面機会に関係する可能性があります。増加理由・相性勝率・次週順位はこの集計からは分かりません。";
  const proposal =
    "関連座学と取得済み構築を確認し、同じ開始盤面で対面手順を比べる練習を検討してください。";
  function chooseFamily(name: string) {
    setNotice(undefined);
    setFamily(name);
    setVariant(undefined);
    setDetailTab("types");
    setPoint("");
  }
  const related = rows("documents").filter(
    (d) =>
      d.published !== false &&
      d.publication_state !== "draft" &&
      ["used_type", "opponent_type"].some(
        (k) =>
          String(
            (
              (d.metadata as Record<string, unknown>)?.[k] as Record<
                string,
                unknown
              >
            )?.family ?? "",
          ) === selectedFamily,
      ),
  );
  function studyContext(d: StoredRecord) {
    if (d.scope === "practice") return String(d.practice_id ?? "");
    if (d.owner === user || d.scope === "core") return "";
    return String(
      rows("practice_studies").find(
        (g) =>
          g.document_id === d.id &&
          rows("participants").some(
            (p) => p.practice_id === g.practice_id && p.user_id === user,
          ),
      )?.practice_id ?? "",
    );
  }
  const relatedLinks = (
    <>
      {related.length ? (
        related.slice(0, 5).map((d) => (
          <Button key={d.id} onClick={() => open(d, true, studyContext(d))}>
            {String(d.title)}
          </Button>
        ))
      ) : (
        <p className="muted">対応する閲覧可能な座学はありません。</p>
      )}
      <p className="muted">確認状態はここでは判定していません。</p>
    </>
  );
  async function addTarget() {
    const id = String(
      await rpc("add_metagame_practice_target", {
        target: practiceId,
        selected_family: selectedFamily,
        selected_variant: "",
        starts: w.from,
        ends: w.to,
        format_name: f,
        regulation_name: r,
        coverage_name: c,
      }),
    );
    targetRevision.current++;
    setTargets((previous) => [
      ...previous.filter((t) => t.id !== id),
      {
        id,
        user_id: user,
        practice_id: practiceId,
        family: selectedFamily,
        variant: "",
        evidence: { ...w },
      },
    ]);
    setDialog("");
    setNotice({ text: "練習候補に追加しました。", error: false });
    try {
      const next = await rpc("my_metagame_practice_targets", {});
      if (!Array.isArray(next)) throw Error("invalid response");
      setTargets(next as StoredRecord[]);
    } catch {
      setNotice({
        text: "追加は完了しました。候補一覧の更新に失敗しました。再読込してください。",
        error: true,
      });
    }
  }
  async function removeTarget(id: string) {
    await rpc("remove_metagame_practice_target", { target: id });
    targetRevision.current++;
    setTargets((previous) => previous.filter((t) => t.id !== id));
    setNotice({ text: "練習候補への追加を取り消しました。", error: false });
  }
  const practiceAction = (
    <>
      {!scoped.rows.length ? (
        <p>この期間の根拠がないため追加できません。</p>
      ) : targetError ? (
        <p role="alert">
          {targetError}
          <Button onClick={() => setReload((n) => n + 1)}>再読込</Button>
        </p>
      ) : futurePractices.length ? (
        already ? (
          <>
            <p>
              「
              {String(
                futurePractices.find((p) => p.id === already.practice_id)
                  ?.title,
              )}
              」に追加済み
            </p>
            <Button
              onClick={() => void perform(() => removeTarget(already.id))}
              disabled={busy}
            >
              追加を取り消す
            </Button>
            <Button
              onClick={() =>
                setPage("practice-detail", String(already.practice_id))
              }
            >
              練習会を開く
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            onClick={() => setDialog("practice")}
            disabled={busy}
          >
            次回の練習に追加
          </Button>
        )
      ) : (
        <p className="muted">参加予定の練習会があると追加できます。</p>
      )}
    </>
  );
  const chartWindows = Array.from({ length: weeks }, (_, i) => ({
    ...w,
    to: shift(to, -7 * (weeks - i - 1)),
    from: shift(to, -7 * (weeks - i - 1) - 6),
  }));
  const paletteFamilies = aggregate(events, {
    ...w,
    from:
      completeFrom && completeFrom > shift(to, -41)
        ? completeFrom
        : shift(to, -41),
  }).groups.map((group) => group.family);
  const trendFamilies = paletteFamilies.slice(0, 4);
  const enabled = series === null ? trendFamilies : series;
  const activeSeries = trendFamilies.filter(
    (g) => enabled.includes(g) && (scope === "all" || scope === g),
  );
  const filterFields = (
    <div className="metagame-filters">
      {" "}
      <label>
        集計終了日
        <Input
          type="date"
          value={to}
          max={today()}
          onChange={(e) => {
            if (e.target.value) {
              setEnd(e.target.value);
              setPoint("");
            }
          }}
        />
      </label>
      <label>
        形式
        <SelectControl
          value={f}
          onChange={(e) => {
            setFormat(e.target.value);
            setFamily("");
            setSeries(null);
            setScope("all");
            setPoint("");
          }}
        >
          {(formats.length ? formats : [f]).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </SelectControl>
      </label>
      <label>
        レギュレーション
        <SelectControl
          value={r}
          onChange={(e) => {
            setReg(e.target.value);
            setFamily("");
            setSeries(null);
            setScope("all");
            setPoint("");
          }}
        >
          {(regs.length ? regs : [r]).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </SelectControl>
      </label>
      <label>
        収集範囲
        <SelectControl
          value={c}
          onChange={(e) => {
            setCoverage(e.target.value);
            setPoint("");
          }}
        >
          {(coverages.length ? coverages : [c]).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </SelectControl>
      </label>
    </div>
  );
  return (
    <section className="metagame" aria-label="環境考察">
      <div className="metagame-title">
        {family ? (
          <h2>{selectedFamily}</h2>
        ) : (
          <span className="dashboard-kicker">METAGAME REPORT</span>
        )}
        {fetching && <span role="status">読込中…</span>}
      </div>
      <p className="muted">
        入賞の動きから、次の練習を見つける。使用率・勝率ではありません。
      </p>
      {fetchError && (
        <p className="notice" role="alert">
          {fetchError}
          {snapshot && " 最終成功の表示を保持しています。"}
          <Button onClick={() => setReload((n) => n + 1)} disabled={fetching}>
            再読込
          </Button>
        </p>
      )}
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className="notice"
          data-tone={notice.error ? "error" : "success"}
        >
          {notice.text}
        </p>
      )}
      {snapshot && (
        <>
          <div className="metagame-summary">
            <div className="metagame-filters">
              <div role="group" aria-label="集計日数">
                {[7, 28].map((days) => (
                  <Button
                    key={days}
                    aria-pressed={period === days}
                    onClick={() => {
                      setPeriod(days);
                      setPoint("");
                      setNotice(undefined);
                    }}
                  >
                    {days}日間
                  </Button>
                ))}
              </div>
              <Button onClick={() => setDialog("filters")}>
                形式・集計条件
              </Button>
            </div>
            <p className="muted">
              {f} · {r} · {c}
            </p>
            <p className="metagame-meta">
              {w.from}〜{w.to} · <br />
              最終取込成功 {time(snapshot.lastSuccess)} ·
              全大会・全入賞を網羅していません。
              <Button onClick={() => setDialog("sources")}>
                出典・入力データ
              </Button>
            </p>
          </div>
          {events.length > 0 &&
            (!data.currentObserved || !data.previousObserved) && (
              <p className="muted">
                比較期間に観測のない週があるため、前期間差・過去順位は表示しません。
              </p>
            )}
          {snapshot.truncated && (
            <p role="status">
              直近256大会までの表示です。{completeFrom}
              より前を含む期間は集計・比較しません。最古日の途中切り出しも除外します。
            </p>
          )}
          {lastFailed && (
            <p role="alert">
              取込に失敗しました。最終成功 {time(snapshot.lastSuccess)}{" "}
              のデータを表示しています。
            </p>
          )}
          {!events.length ? (
            <p>
              {lastFailed
                ? "データを準備できませんでした。管理者が取込内容を確認してください。"
                : "まだ入賞結果がありません。データ登録後に表示します。"}
            </p>
          ) : (
            <>
              {family ? (
                <>
                  <Button
                    onClick={() => {
                      setFamily("");
                      setVariant(undefined);
                    }}
                  >
                    環境一覧に戻る
                  </Button>
                  <div
                    className="metagame-tabs"
                    role="group"
                    aria-label="系統の表示"
                  >
                    {[
                      ["types", "型・対面座学"],
                      ["changes", "構築の変化"],
                    ].map(([id, label]) => (
                      <Button
                        key={id}
                        aria-pressed={detailTab === id}
                        onClick={() => {
                          setNotice(undefined);
                          setDetailTab(id);
                        }}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  {detailTab === "types" ? (
                    <div className="metagame-grid">
                      <div>
                        <h3>型別の内訳</h3>
                        <p>
                          系統内 {scoped.rows.length}件 / 全対象{" "}
                          {data.current.total}件
                        </p>
                        {variants.map((v) => (
                          <p key={v}>
                            {v || "型未分類"}：
                            {scoped.rows.filter((r) => r.variant === v).length}
                            件
                          </p>
                        ))}
                        <h3>集計内訳</h3>
                        <p>{fact}</p>
                        <Button onClick={() => setDialog("evidence")}>
                          根拠・生成ルール
                        </Button>
                      </div>
                      <aside>
                        <h3>対面座学</h3>
                        {relatedLinks}
                        {practiceAction}
                      </aside>
                    </div>
                  ) : (
                    <>
                      <label>
                        比較する型
                        <SelectControl
                          value={selectedVariant}
                          onChange={(e) => setVariant(e.target.value)}
                        >
                          {variants.map((v) => (
                            <option key={v} value={v}>
                              {v || "型未分類"}
                            </option>
                          ))}
                        </SelectControl>
                      </label>
                      <h3>採用率の変化</h3>
                      <p>
                        1枚以上採用した構築数 /
                        構築取得数。未取得は不採用に含めません。
                      </p>
                      <p>
                        前期間 {cards.before.complete.length}/
                        {cards.before.rows.length}構築取得（
                        {percent(
                          cards.before.rows.length
                            ? (cards.before.complete.length /
                                cards.before.rows.length) *
                                100
                            : null,
                        )}
                        ） · 今回 {cards.now.complete.length}/
                        {cards.now.rows.length}構築取得（
                        {percent(
                          cards.now.rows.length
                            ? (cards.now.complete.length /
                                cards.now.rows.length) *
                                100
                            : null,
                        )}
                        ）
                      </p>
                      {!cards.now.complete.length &&
                      !cards.before.complete.length ? (
                        <p>カード別構築データがないため比較できません。</p>
                      ) : (
                        <div className="metagame-table">
                          <table>
                            <thead>
                              <tr>
                                <th>カード</th>
                                <th>前期間</th>
                                <th>今回</th>
                                <th>差</th>
                              </tr>
                            </thead>
                            <tbody>
                              {cards.cards.map((card) => (
                                <tr key={card.cardId}>
                                  <th>{card.name}</th>
                                  <td>
                                    {percent(card.previousShare)}
                                    <small>
                                      {cards.before.complete.length
                                        ? `${card.previousCount}/${cards.before.complete.length}`
                                        : "構築未取得"}
                                    </small>
                                  </td>
                                  <td>
                                    {percent(card.share)}
                                    <small>
                                      {cards.now.complete.length
                                        ? `${card.count}/${cards.now.complete.length}`
                                        : "構築未取得"}
                                    </small>
                                  </td>
                                  <td>{points(card.delta)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      <h3>代表リストの比較</h3>
                      <p>同じ型の各期間1リスト。全体平均ではありません。</p>
                      {difference ? (
                        <>
                          <p>
                            前期間 {beforeList.eventId} / {beforeList.key} と
                            今回 {nowList.eventId} / {nowList.key}
                          </p>
                          <div className="metagame-table">
                            <table>
                              <thead>
                                <tr>
                                  <th>カード</th>
                                  <th>前回</th>
                                  <th>今回</th>
                                  <th>増減</th>
                                </tr>
                              </thead>
                              <tbody>
                                {difference.rows.map((row) => (
                                  <tr key={row.cardId}>
                                    <th>{row.name}</th>
                                    <td>{row.before}</td>
                                    <td>{row.now}</td>
                                    <td>
                                      {row.delta > 0 ? "+" : ""}
                                      {row.delta}
                                    </td>
                                  </tr>
                                ))}
                                <tr>
                                  <th>合計</th>
                                  <td>60枚</td>
                                  <td>60枚</td>
                                  <td>増減0</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          <p>
                            {difference.replacements}
                            枚を差し替え（増計＝減計）。
                          </p>
                        </>
                      ) : (
                        <p>
                          両期間の60枚構築が必要です。片期間だけでは差分を計算しません。
                        </p>
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  <Dashboard
                    data={data}
                    events={events}
                    windows={chartWindows}
                    families={paletteFamilies}
                    choose={chooseFamily}
                    chart={
                      <section
                        className="dashboard-trend"
                        id="environment-trend"
                      >
                        <div className="dashboard-cardhead">
                          <h3>入賞シェアの推移</h3>
                          <span>週単位 · %</span>
                        </div>
                        <p className="muted">
                          淡い帯は選択した集計期間。線・記号・色で系統を区別します。
                        </p>
                        <details className="dashboard-chart-settings">
                          <summary>推移の表示設定</summary>{" "}
                          <div className="metagame-filters">
                            <label>
                              推移の期間
                              <SelectControl
                                value={weeks}
                                onChange={(e) => {
                                  setWeeks(Number(e.target.value));
                                  setPoint("");
                                }}
                              >
                                <option value={6}>直近6週間</option>
                                <option value={4}>直近4週間</option>
                              </SelectControl>
                            </label>
                            <label>
                              表示系統
                              <SelectControl
                                value={scope}
                                onChange={(e) => {
                                  setScope(e.target.value);
                                  setPoint("");
                                }}
                              >
                                <option value="all">上位4系統</option>
                                {trendFamilies.map((g) => (
                                  <option key={g}>{g}</option>
                                ))}
                              </SelectControl>
                            </label>
                          </div>
                        </details>
                        <div className="metagame-legend">
                          {trendFamilies.map((g, i) => (
                            <Button
                              key={g}
                              style={{ color: chartColors[i] }}
                              aria-pressed={enabled.includes(g)}
                              onClick={() => {
                                setSeries(
                                  enabled.includes(g)
                                    ? enabled.filter((x) => x !== g)
                                    : [...enabled, g],
                                );
                                setPoint("");
                              }}
                            >
                              {chartGlyphs[i]} {g}
                            </Button>
                          ))}
                        </div>
                        {activeSeries.length ? (
                          <TrendPlot>
                            {(plotWidth) => {
                              const left = 55;
                              const span = plotWidth - left - 35;
                              const x = (i: number) =>
                                left + (i * span) / (weeks - 1);
                              const markerStep = Math.min(
                                12,
                                span / (weeks - 1) / 4,
                              );
                              const hitRadius = Math.max(
                                1,
                                Math.min(6, markerStep / 2 - 0.5),
                              );
                              const maximum = Math.max(
                                0,
                                ...chartWindows.flatMap((cw) => {
                                  const week = aggregate(events, cw);
                                  return activeSeries.map((name) =>
                                    week.total
                                      ? (week.groups.find(
                                          (g) => g.family === name,
                                        )?.share ?? 0)
                                      : 0,
                                  );
                                }),
                              );
                              const step =
                                maximum >= 75
                                  ? 25
                                  : Math.max(5, Math.ceil(maximum / 3 / 5) * 5);
                              const ceiling = maximum >= 75 ? 100 : step * 3;
                              const ticks = Array.from(
                                { length: maximum >= 75 ? 5 : 4 },
                                (_, i) => i * step,
                              );
                              const y = (value: number) =>
                                255 - (value / ceiling) * 220;
                              const markerOffset = (
                                i: number,
                                family: string,
                                value: number,
                              ) => {
                                const sample = aggregate(
                                  events,
                                  chartWindows[i],
                                );
                                const near = activeSeries.filter(
                                  (name) =>
                                    Math.abs(
                                      y(
                                        sample.groups.find(
                                          (group) => group.family === name,
                                        )?.share ?? 0,
                                      ) - y(value),
                                    ) < 12,
                                );
                                return (
                                  (near.indexOf(family) -
                                    (near.length - 1) / 2) *
                                  markerStep
                                );
                              };
                              return (
                                <svg
                                  viewBox={`0 0 ${plotWidth} 300`}
                                  role="group"
                                  aria-label="入賞シェア推移。縦軸%、横軸各週。点と週別ボタンを選択できます。"
                                >
                                  <rect
                                    x={Math.max(
                                      left,
                                      x(weeks - 1 - (period / 7 - 0.5)),
                                    )}
                                    y="35"
                                    width={
                                      plotWidth -
                                      35 -
                                      Math.max(
                                        left,
                                        x(weeks - 1 - (period / 7 - 0.5)),
                                      )
                                    }
                                    height="220"
                                    fill="#f1f4f9"
                                  />
                                  {ticks.map((n) => (
                                    <g key={n}>
                                      <line
                                        x1="45"
                                        x2={plotWidth - 20}
                                        y1={y(n)}
                                        y2={y(n)}
                                        stroke="#cbd2dc"
                                      />
                                      <text
                                        x="40"
                                        y={y(n) + 4}
                                        textAnchor="end"
                                      >
                                        {n}%
                                      </text>
                                    </g>
                                  ))}
                                  {chartWindows.map((cw, i) => (
                                    <text
                                      key={cw.to}
                                      x={x(i)}
                                      y="285"
                                      fontSize={plotWidth < 400 ? 11 : 13}
                                      textAnchor="middle"
                                    >
                                      {cw.from.slice(5).replace("-", "/")}
                                    </text>
                                  ))}
                                  {activeSeries.map((g) => {
                                    const index = trendFamilies.indexOf(g),
                                      values = chartWindows.map((cw) => {
                                        const d = aggregate(events, cw);
                                        return d.total
                                          ? (d.groups.find(
                                              (x) => x.family === g,
                                            )?.share ?? 0)
                                          : null;
                                      });
                                    return (
                                      <g key={g} stroke={chartColors[index]}>
                                        {values.map((n, i) =>
                                          n === null ? null : (
                                            <g key={i}>
                                              {i > 0 &&
                                                values[i - 1] !== null && (
                                                  <line
                                                    pointerEvents="none"
                                                    x1={x(i - 1)}
                                                    x2={x(i)}
                                                    y1={y(values[i - 1]!)}
                                                    y2={y(n)}
                                                    strokeWidth="3"
                                                    strokeDasharray={
                                                      chartDashes[index]
                                                    }
                                                  />
                                                )}
                                              <g
                                                role="button"
                                                transform={`translate(${markerOffset(i, g, n)} 0)`}
                                                tabIndex={0}
                                                aria-label={`${chartWindows[i].from}週 ${g} ${percent(n)}`}
                                                onClick={() => {
                                                  const cw = chartWindows[i],
                                                    d = aggregate(events, cw),
                                                    prev = aggregate(
                                                      events,
                                                      previousWindow(cw),
                                                    ),
                                                    count =
                                                      d.groups.find(
                                                        (x) => x.family === g,
                                                      )?.count ?? 0,
                                                    old =
                                                      prev.groups.find(
                                                        (x) => x.family === g,
                                                      )?.count ?? 0;
                                                  setPoint(
                                                    `${cw.from}週 ${g} ${count}/${d.total}件 ${percent(n)} 前週比${points(prev.total ? n - (old / prev.total) * 100 : null)}`,
                                                  );
                                                }}
                                                onKeyDown={(e) => {
                                                  if (
                                                    e.key === "Enter" ||
                                                    e.key === " "
                                                  ) {
                                                    e.preventDefault();
                                                    e.currentTarget.dispatchEvent(
                                                      new MouseEvent("click", {
                                                        bubbles: true,
                                                      }),
                                                    );
                                                  }
                                                }}
                                              >
                                                <circle
                                                  cx={x(i)}
                                                  cy={y(n)}
                                                  r={hitRadius}
                                                  fill="transparent"
                                                  stroke="none"
                                                />
                                                {index === 0 ? (
                                                  <circle
                                                    cx={x(i)}
                                                    cy={y(n)}
                                                    r="3.5"
                                                    fill="white"
                                                    strokeWidth="1.8"
                                                  />
                                                ) : index === 1 ? (
                                                  <rect
                                                    x={x(i) - 3}
                                                    y={y(n) - 3}
                                                    width="6"
                                                    height="6"
                                                    transform={`rotate(45 ${x(i)} ${y(n)})`}
                                                    fill="white"
                                                    strokeWidth="1.8"
                                                  />
                                                ) : index === 2 ? (
                                                  <path
                                                    d={`M${x(i)},${y(n) - 4} l4,7 h-8 Z`}
                                                    fill="white"
                                                    strokeWidth="1.8"
                                                  />
                                                ) : (
                                                  <rect
                                                    x={x(i) - 3}
                                                    y={y(n) - 3}
                                                    width="6"
                                                    height="6"
                                                    fill="white"
                                                    strokeWidth="1.8"
                                                  />
                                                )}
                                              </g>
                                            </g>
                                          ),
                                        )}
                                      </g>
                                    );
                                  })}
                                </svg>
                              );
                            }}
                          </TrendPlot>
                        ) : (
                          <p>
                            {trendFamilies.length
                              ? "凡例を選択して推移を表示してください。"
                              : "推移を表示できる観測がありません。"}
                          </p>
                        )}
                        {chartWindows.some(
                          (cw) => aggregate(events, cw).total === 0,
                        ) && (
                          <p>
                            欠損または上限外の週があります。0%として補完しません。
                          </p>
                        )}
                        <details className="metagame-chart-data">
                          <summary>週別データを選ぶ</summary>
                          {chartWindows.map((cw) => {
                            const d = aggregate(events, cw);
                            return (
                              <div key={cw.to}>
                                <b>
                                  {cw.from}〜{cw.to}
                                </b>
                                {!d.total ? (
                                  <p>
                                    {d.available
                                      ? "欠損週（0%ではありません）"
                                      : "表示上限外（集計不可）"}
                                  </p>
                                ) : (
                                  activeSeries.map((g) => {
                                    const count =
                                      d.groups.find((x) => x.family === g)
                                        ?.count ?? 0;
                                    const prev = aggregate(
                                        events,
                                        previousWindow(cw),
                                      ),
                                      old =
                                        prev.groups.find((x) => x.family === g)
                                          ?.count ?? 0;
                                    const label = `${cw.from}週 ${g} ${count}/${d.total}件 ${percent((count / d.total) * 100)} 前週比${points(prev.total ? (count / d.total) * 100 - (old / prev.total) * 100 : null)}`;
                                    return (
                                      <Button
                                        key={g}
                                        onClick={() => setPoint(label)}
                                      >
                                        {g} {percent((count / d.total) * 100)}
                                      </Button>
                                    );
                                  })
                                )}
                              </div>
                            );
                          })}
                        </details>
                        <p role="status">
                          {point ||
                            "週別のボタンを選ぶと、件数・母数・前週差を表示します。"}
                        </p>
                        <p className="muted">
                          未表示の系統を含め各週100%。欠損週の線はつなぎません。
                        </p>
                      </section>
                    }
                    insight={
                      <section
                        className="metagame-notes metagame-next-summary dashboard-insight"
                        aria-label="変化から次の練習へ"
                      >
                        <span className="dashboard-kicker">
                          CHANGE → PRACTICE
                        </span>
                        <h3>
                          {recommendation
                            ? `${recommendation.family}の変化を、次の練習へ。`
                            : "入賞の変化から、次の練習へ。"}
                        </h3>
                        {recommendation ? (
                          <>
                            <strong className="dashboard-rise">
                              {points(recommendation.delta)}
                            </strong>
                            <p>
                              {oldScoped.rows.length}件 → {scoped.rows.length}件
                              ·{" "}
                              {recommendation.reference
                                ? "少数件の参考表示"
                                : "収集対象内の変化"}
                            </p>
                          </>
                        ) : (
                          <p>
                            比較可能な増加候補はありません。入賞一覧から系統を選んでください。
                          </p>
                        )}
                        <span className="metagame-tag">
                          ルール・テンプレ生成
                        </span>
                        <details>
                          <summary>観測事実・仮説・練習の考え方</summary>
                          <h4>観測事実</h4>
                          <p>{fact}</p>
                          <h4>仮説</h4>
                          <p>{hypothesis}</p>
                          <h4>次の練習</h4>
                          <p>{proposal}</p>
                        </details>
                        {selectedFamily && (
                          <>
                            <Button onClick={() => setDialog("evidence")}>
                              根拠・生成ルール
                            </Button>
                            <Button onClick={() => setDialog("note")}>
                              座学の下書きにする
                            </Button>
                          </>
                        )}
                        {recommendation && (
                          <div className="dashboard-practice">
                            {practiceAction}
                            <Button
                              onClick={() =>
                                chooseFamily(recommendation.family)
                              }
                            >
                              型・対面座学を見る
                            </Button>
                            <h4>関連する座学</h4>
                            {relatedLinks}
                          </div>
                        )}
                      </section>
                    }
                  />
                </>
              )}
            </>
          )}
        </>
      )}
      {role === "admin" && (
        <details
          className="metagame-admin"
          onToggle={(e) => setCollectionOpen(e.currentTarget.open)}
        >
          <summary>データ更新（管理者）</summary>
          <CollectionPanel
            active={collectionOpen}
            onRegistered={() => setReload((n) => n + 1)}
          />
          <details>
            <summary>CSVによる保守取込（通常は不要）</summary>
            <p>
              通常は自動更新またはURLから取得します。CSVは既存データの保守用です。
            </p>
            <p>
              選手名・記事本文・紹介枠を入れず、公式eventID＋結果識別を揃えてください。cardsは60枚のJSON配列、未取得は空欄。
            </p>
            <details>
              <summary>CSVひな形</summary>
              <pre>{services.metagameCSVTemplate}</pre>
            </details>
            <Form
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  const batch = services.parseMetagameCSV(csv);
                  if (!request.current || request.current.text !== csv)
                    request.current = { text: csv, id: services.localId() };
                  const result = (await rpc("import_metagame", {
                    request_key: request.current.id,
                    payload: batch.events,
                  })) as { status: string; errorCode?: string };
                  if (result.status !== "success") {
                    request.current = undefined;
                    setReload((n) => n + 1);
                    throw Error(
                      result.errorCode === "40001"
                        ? "既存結果と一致しないため反映しませんでした。結果識別・分類・構築を確認してください。"
                        : "取込に失敗しました。入力を保持しています。",
                    );
                  }
                  request.current = undefined;
                  setNotice({
                    text: `取込を完了しました。記事紹介${batch.excluded}行は除外しました。`,
                    error: false,
                  });
                  setReload((n) => n + 1);
                });
              }}
            >
              <label>
                CSVデータ
                <Textarea
                  value={csv}
                  onChange={(e) => setCSV(e.target.value)}
                  rows={7}
                  required
                  disabled={busy}
                />
              </label>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? "取込中…" : "確認した結果を取り込む"}
              </Button>
            </Form>
            {snapshot?.history.length ? (
              <ul>
                {snapshot.history.map((h) => (
                  <li key={h.id}>
                    {time(h.created_at)} ·{" "}
                    {h.status === "success" ? "成功" : "失敗（最終成功を保持）"}
                  </li>
                ))}
              </ul>
            ) : (
              <p>取込履歴はありません。</p>
            )}
          </details>
        </details>
      )}
      {dialog && (
        <Modal
          title={
            {
              filters: "集計条件",
              sources: "出典・入力データ",
              evidence: "考察の根拠",
              practice: "次回の練習に追加",
              note: "座学の下書きにする",
            }[dialog] ?? dialog
          }
          onClose={() => {
            if (!busy) setDialog("");
          }}
        >
          {dialog === "filters" ? (
            <>
              {filterFields}
              <p className="muted">
                条件を変更すると、同条件・同期間の前期間と再集計します。
              </p>
              <Button onClick={() => setDialog("")}>条件で表示</Button>
            </>
          ) : dialog === "sources" ? (
            <>
              <p>
                対象 {data.current.total}件 / {data.current.events.length}
                大会。公式eventID＋結果識別で重複排除。記事紹介は除外。
              </p>
              {data.current.events.map((e) => (
                <section key={e.eventId}>
                  <h3>{e.title}</h3>
                  <p>
                    {e.date} · {e.format} · {e.regulation} · {e.coverage} ·{" "}
                    {e.results.length}件
                  </p>
                  <a
                    href={`https://players.pokemon-card.com/event/detail/${e.eventId}/result`}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                  >
                    公式結果 {e.eventId}
                  </a>
                  <details>
                    <summary>順位・結果識別・来歴</summary>
                    {e.results.map((r) => (
                      <div key={r.key}>
                        <b>
                          {r.rank}位枠 · {r.key} · {r.family} /{" "}
                          {r.variant || "型未分類"}
                        </b>
                        <p>公式deckID：{r.deckId}</p>
                        {r.sources.map((s) => (
                          <p key={JSON.stringify(s)}>
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                            >
                              出典
                            </a>{" "}
                            · 分類raw：{s.rawClassification}
                          </p>
                        ))}
                      </div>
                    ))}
                  </details>
                </section>
              ))}
            </>
          ) : dialog === "evidence" ? (
            <>
              <h3>観測事実</h3>
              <p>{fact}</p>
              <p>
                前期間 {previous.from}〜{previous.to}
                。形式・レギュレーション・収集範囲は同じ条件です。
              </p>
              <h3>生成ルール</h3>
              <p>
                前期間がある場合に+2pt以上を候補化。母数
                {referenceThresholds.denominator}件未満／系統
                {referenceThresholds.family}
                件未満は参考で、精度保証ではありません。座学の未確認状態とは照合していません。
              </p>
              <h3>仮説</h3>
              <p>{hypothesis}</p>
              <h3>次の練習</h3>
              <p>{proposal}</p>
              <Button onClick={() => setDialog("sources")}>出典を見る</Button>
            </>
          ) : dialog === "practice" ? (
            <Form
              onSubmit={(e) => {
                e.preventDefault();
                void perform(addTarget);
              }}
            >
              <p>
                {selectedFamily} · {fact}
              </p>
              <label>
                追加する練習会
                <SelectControl
                  value={practiceId}
                  onChange={(e) => setPractice(e.target.value)}
                  disabled={busy}
                >
                  {futurePractices.map((p) => (
                    <option value={p.id} key={p.id}>
                      {String(p.title)}
                    </option>
                  ))}
                </SelectControl>
              </label>
              <p>
                参加予定の本人だけの練習候補として記録します。参加者全員の予定を変更しません。
              </p>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || !practiceId}
              >
                追加する
              </Button>
            </Form>
          ) : (
            <Form
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  const environment =
                    noteEnvironment ||
                    String(
                      rows("environments").find((e) => e.format === f)?.id ??
                        "",
                    );
                  if (!environment) throw Error("保存する環境を選んでください");
                  const key = JSON.stringify([w, selectedFamily, environment]);
                  if (!noteRequest.current || noteRequest.current.key !== key)
                    noteRequest.current = {
                      key,
                      id: services.localId(),
                      request: services.localId(),
                    };
                  const text = [
                    `観測事実：${fact}`,
                    `仮説：${hypothesis}`,
                    `次の練習：${proposal}`,
                    "ルール・テンプレ生成。原因や勝率の推定ではありません。",
                    ...new Set(
                      scoped.events.flatMap((e) =>
                        e.results.flatMap((r) => r.sources.map((s) => s.url)),
                      ),
                    ),
                  ].join("\n");
                  const saved = await saveStudy({
                    id: noteRequest.current.id,
                    request_id: noteRequest.current.request,
                    title: `環境考察：${selectedFamily} ${w.to}`,
                    kind: "matchup",
                    scope: "private",
                    publication_state: "draft",
                    publication_intent: "draft",
                    environment_id: environment,
                    body: {
                      type: "doc",
                      content: text.split("\n").map((text) => ({
                        type: "paragraph",
                        content: [{ type: "text", text }],
                      })),
                    },
                    plain: text,
                    metadata: {
                      unifiedBodyVersion: 1,
                      deckTypeVersion: 1,
                      environmentEvidence: {
                        ...w,
                        eventIds: scoped.events.map((e) => e.eventId),
                      },
                    },
                  });
                  try {
                    await refresh();
                  } catch {
                    setNotice({
                      text: "下書きは保存しました。一覧の更新は再読込してください。",
                      error: true,
                    });
                  }
                  setDialog("");
                  open(saved, true);
                });
              }}
            >
              <p>
                自分だけの下書きとして保存します。公開や練習回への共有は行いません。
              </p>
              <label>
                座学の環境
                <SelectControl
                  value={
                    noteEnvironment ||
                    String(
                      rows("environments").find((e) => e.format === f)?.id ??
                        "",
                    )
                  }
                  onChange={(e) => setNoteEnvironment(e.target.value)}
                  required
                >
                  {rows("environments")
                    .filter((e) => e.format === f)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {String(e.name)}
                      </option>
                    ))}
                </SelectControl>
              </label>
              <Button type="submit" disabled={busy} variant="primary">
                下書きとして保存
              </Button>
            </Form>
          )}
        </Modal>
      )}
    </section>
  );
}
