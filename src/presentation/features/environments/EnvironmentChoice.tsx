import { useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { formatOf } from "../../../domain/regulations/regulation";
import { Input } from "../../../shared/ui/Controls";
import { SelectControl } from "../../../shared/ui/Select";
export function EnvironmentChoice({
  environments,
  current,
  value,
  name = "environment_id",
}: {
  environments: StoredRecord[];
  current: string;
  value?: string;
  name?: string;
}) {
  const initial = value || current;
  const [environment, setEnvironment] = useState(initial);
  const [format, setFormat] = useState(
    formatOf(environments.find((e) => e.id === initial)),
  );
  const options = environments.filter((e) => formatOf(e) === format);
  const selected = environments.find((e) => e.id === environment);
  return (
    <section className="environment-choice">
      <label>
        対象形式
        <SelectControl
          value={format}
          onChange={(e) => {
            const next = e.target.value;
            setFormat(next);
            setEnvironment(
              next === "スタンダード"
                ? current
                : (environments.find((v) => formatOf(v) === "エクストラ")?.id ??
                    ""),
            );
          }}
        >
          <option>スタンダード</option>
          <option>エクストラ</option>
        </SelectControl>
      </label>
      <Input type="hidden" name={name} value={environment} />
      <p>
        {format === "スタンダード"
          ? `対象：${String(selected?.name ?? "設定を取得中")}${environment !== current ? "（過去環境）" : ""}`
          : "エクストラ：標準の3マーク制限は適用しません。自動使用可否判定はありません。"}
      </p>
      {format === "スタンダード" && (
        <details>
          <summary>過去環境を指定（任意）</summary>
          <label>
            対象環境
            <SelectControl
              value={environment}
              onChange={(e) => setEnvironment(e.target.value)}
              required
            >
              {options.map((e) => (
                <option key={e.id} value={e.id}>
                  {String(e.name)}
                  {e.id === current ? " · 現行" : ""}
                </option>
              ))}
            </SelectControl>
          </label>
        </details>
      )}
    </section>
  );
}
