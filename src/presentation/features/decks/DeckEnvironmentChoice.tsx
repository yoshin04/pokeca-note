import { useState } from "react";
import type { StoredRecord } from "../../../application/records/stored-record";
import { SelectControl } from "../../../shared/ui/Select";
import { EnvironmentSummary } from "../environments/EnvironmentSummary";

export function DeckEnvironmentChoice({
  environments,
  initial,
  current,
  onDirty,
}: {
  environments: StoredRecord[];
  initial: string;
  current: string;
  onDirty: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label>
        レギュレーション
        <SelectControl
          name="environment_id"
          value={value}
          required
          onChange={(event) => {
            setValue(event.target.value);
            onDirty();
          }}
        >
          <option value="" disabled>
            未設定（選択してください）
          </option>
          {environments.map((environment) => (
            <option key={environment.id} value={environment.id}>
              {String(environment.name)}
              {environment.id === current ? " · 現行" : ""}
            </option>
          ))}
        </SelectControl>
      </label>
      <EnvironmentSummary
        environment={environments.find(
          (environment) => environment.id === value,
        )}
      />
      <p>選択肢は環境設定で管理します。公式の自動使用可否判定はありません。</p>
    </>
  );
}
