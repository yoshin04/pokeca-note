import type { StoredRecord } from "../../../application/records/stored-record";
import { formatOf } from "../../../domain/regulations/regulation";

export function EnvironmentSummary({
  environment,
}: {
  environment?: StoredRecord;
}) {
  return (
    <small className="environment-summary">
      {environment
        ? `${String(environment.name)} / ${formatOf(environment)} / ${formatOf(environment) === "エクストラ" ? "標準マーク制限なし" : `有効マーク ${(Array.isArray(environment.marks) ? environment.marks : []).join("・")}`}`
        : "レギュレーション未設定"}
    </small>
  );
}
