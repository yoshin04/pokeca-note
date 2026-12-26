import type { StoredRecord } from "../../../application/records/stored-record";
import { studyVisibility } from "./publicationVisibility";
export function StudyVisibility({
  document,
  user,
  shares,
  editing = false,
}: {
  document: StoredRecord;
  user: string;
  shares: StoredRecord[];
  editing?: boolean;
}) {
  const visible = studyVisibility(document, user, shares, shares.length < 1000);
  const label =
    editing && visible.state !== "preparing" ? "未保存" : visible.label;
  const audience =
    editing && visible.state !== "preparing"
      ? `保存先：${visible.audience || visible.label}`
      : visible.audience;
  return (
    <p className="study-visibility" aria-label="公開状態">
      <span className="visibility-badge" data-state={visible.state}>
        {label}
      </span>
      {audience && <span>{audience}</span>}
    </p>
  );
}
