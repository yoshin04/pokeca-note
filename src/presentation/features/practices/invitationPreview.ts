export const invitationTimeZone = "Asia/Tokyo";
export type InvitationPreview = {
  title: string;
  starts: string | null;
  ends: string | null;
  location: string;
  time_zone: string;
};
export function invitationPreview(value: unknown): InvitationPreview {
  if (
    !value ||
    typeof value !== "object" ||
    typeof (value as Record<string, unknown>).title !== "string"
  )
    throw Error(
      "招待の案内を取得できませんでした。リンクを再確認してください。",
    );
  const row = value as Record<string, unknown>;
  return {
    title: row.title as string,
    starts: typeof row.starts === "string" ? row.starts : null,
    ends: typeof row.ends === "string" ? row.ends : null,
    location: typeof row.location === "string" ? row.location : "",
    time_zone: invitationTimeZone,
  };
}
export function invitationDate(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "日時未定";
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: invitationTimeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const p = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  return `${p("year")}年${p("month")}月${p("day")}日（${p("weekday")}） ${p("hour")}:${p("minute")}`;
}
