import type { ReactNode } from "react";
import {
  aggregate,
  percent,
  points,
  type Event,
  type Window,
  type comparison,
} from "../../../domain/metagame/metagame";
import { Button } from "../../../shared/ui/Controls";
export const chartColors = [
  "#203b70",
  "#b69a53",
  "#579d9a",
  "#b57a73",
  "#8269a5",
  "#4e87ad",
  "#758946",
  "#b87738",
];
export const chartGlyphs = ["●", "◆", "▲", "■"];
export const chartDashes = ["", "8 5", "2 5", "8 4 2 4"];
export function seriesPath(
  values: (number | null)[],
  width: number,
  height: number,
  ceiling = 100,
) {
  return values
    .map((value, index) =>
      value === null
        ? ""
        : `${index && values[index - 1] !== null ? "L" : "M"}${(index * width) / Math.max(1, values.length - 1)},${height - (value / ceiling) * height}`,
    )
    .join(" ");
}
type Props = {
  data: ReturnType<typeof comparison>;
  events: Event[];
  windows: Window[];
  families: string[];
  chart: ReactNode;
  insight: ReactNode;
  choose: (family: string) => void;
};
export function Dashboard({
  data,
  events,
  windows,
  families,
  chart,
  insight,
  choose,
}: Props) {
  const top = data.groups.slice(0, 4),
    remainder =
      data.current.total - top.reduce((sum, group) => sum + group.count, 0);
  const slices = [
    ...top.map((group) => ({ name: group.family, count: group.count })),
    ...(remainder > 0 ? [{ name: "その他", count: remainder }] : []),
  ];
  const growth = data.groups
    .filter((group) => group.delta !== null && group.delta > 0)
    .sort((a, b) => b.delta! - a.delta!)[0];
  let offset = 0;
  const color = (family: string) =>
    families.includes(family)
      ? (chartColors[families.indexOf(family)] ??
        `hsl(${(families.indexOf(family) * 137.508) % 360} 35% 42%)`)
      : "#adb5c2";
  return (
    <>
      <div className="dashboard-metrics">
        <div>
          <span>収集した入賞結果</span>
          <strong>
            {data.current.available ? data.current.total : "—"}
            <small>件</small>
          </strong>
          <small>
            {data.current.available
              ? `${data.current.events.length}大会`
              : "集計不可（表示上限外）"}
          </small>
        </div>
        <div>
          <span>最も伸びた系統</span>
          <strong>{growth ? points(growth.delta) : "—"}</strong>
          <small>{growth?.family ?? "比較できる増加データなし"}</small>
        </div>
      </div>
      <div className="dashboard-grid">
        {chart}
        <section className="dashboard-composition" aria-label="現在の入賞構成">
          <div className="dashboard-cardhead">
            <h3>いまの構成</h3>
            <span>入賞シェア</span>
          </div>
          {data.current.available && data.current.total > 0 ? (
            <>
              <div className="dashboard-donut">
                <svg
                  viewBox="0 0 120 120"
                  role="img"
                  aria-label={`対象${data.current.total}件の入賞シェア。内訳は下の一覧。`}
                >
                  {slices.map((slice) => {
                    const share = (slice.count / data.current.total) * 100,
                      start = offset;
                    offset += share;
                    return (
                      <circle
                        key={slice.name}
                        cx="60"
                        cy="60"
                        r="46"
                        pathLength="100"
                        fill="none"
                        stroke={color(slice.name)}
                        strokeWidth="15"
                        strokeDasharray={`${share} ${100 - share}`}
                        strokeDashoffset={-start}
                        transform="rotate(-90 60 60)"
                      />
                    );
                  })}
                </svg>
                <div>
                  <strong>{data.current.total}</strong>
                  <span>対象件数</span>
                </div>
              </div>
              <ul className="dashboard-mix-legend">
                {slices.map((slice) => (
                  <li key={slice.name}>
                    <i
                      style={{ background: color(slice.name) }}
                      aria-hidden="true"
                    />
                    <span>{slice.name}</span>
                    <b>{percent((slice.count / data.current.total) * 100)}</b>
                    <small>
                      {slice.count}/{data.current.total}件
                    </small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              {data.current.available
                ? "対象結果がないため、構成比は — です。"
                : "表示上限外の期間のため、構成比は — です。"}
            </p>
          )}
          <p className="muted">
            {data.current.total
              ? "その他を含め収集対象内で100%。出場者全体の割合ではありません。"
              : "取得できた入賞結果だけを集計します。"}
          </p>
        </section>
        <section className="metagame-ranking dashboard-ranking">
          <div className="dashboard-cardhead">
            <h3>注目のデッキ</h3>
            <span>選ぶと型・対面座学へ</span>
          </div>
          <div className="dashboard-rank-head" aria-hidden="true">
            <span>#</span>
            <span>系統 / 主な型</span>
            <span>週の動き</span>
            <span>シェア</span>
            <span>前期間比</span>
          </div>
          {data.groups.slice(0, 8).map((group) => {
            const values = windows.map((window) => {
              const week = aggregate(events, window);
              return week.total
                ? (week.groups.find((item) => item.family === group.family)
                    ?.share ?? 0)
                : null;
            });
            const variants = [
              ...new Set(
                data.current.rows
                  .filter((row) => row.family === group.family)
                  .map((row) => row.variant)
                  .filter(Boolean),
              ),
            ];
            return (
              <Button
                className="metagame-rank"
                key={group.family}
                onClick={() => choose(group.family)}
              >
                <span className="dashboard-rank-number">
                  {String(group.rank).padStart(2, "0")}
                  <small>
                    {group.previousRank ?? "—"}→{group.rank}
                  </small>
                </span>
                <span className="dashboard-family">
                  {group.family}
                  <small>
                    {variants.slice(0, 2).join(" / ") || "型未分類"}
                  </small>
                </span>
                <svg
                  className="dashboard-spark"
                  viewBox="0 0 80 30"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d={seriesPath(values, 80, 28)}
                    fill="none"
                    stroke={color(group.family)}
                    strokeWidth="2"
                  />
                </svg>
                <span>
                  {percent(group.share)}
                  <small>
                    {group.count}/{data.current.total}件{" "}
                    {group.reference ? "· 参考" : ""}
                  </small>
                </span>
                <span className="dashboard-delta">
                  {points(group.delta)}
                  <small>
                    {group.delta === null
                      ? "比較なし"
                      : group.delta > 0
                        ? "↗ 上昇"
                        : group.delta < 0
                          ? "↘ 減少"
                          : "→ 横ばい"}
                  </small>
                </span>
              </Button>
            );
          })}
          {data.groups.length > 8 && (
            <p className="muted">
              一覧外：
              {data.groups
                .slice(8)
                .reduce((sum, group) => sum + group.count, 0)}
              /{data.current.total}件。全内訳は出典・入力データで確認できます。
            </p>
          )}
          {!data.current.total && (
            <p>
              {data.current.available
                ? "対象期間のデータがないため、シェア・順位・差は — です。"
                : "表示上限外の期間を含むため、シェア・順位・差は表示しません。"}
            </p>
          )}
          <p className="muted">
            差は同期間・同条件の前期間比（pt）。少数件は参考表示です。
          </p>
        </section>
        {insight}
      </div>
    </>
  );
}
