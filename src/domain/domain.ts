export type Row = { id: string; [key: string]: unknown };
export type Anchor = {
  documentId: string;
  revision: number;
  from: number;
  to: number;
  quote: string;
  text: string;
};
export function anchorValid(
  a: Anchor,
  id: string,
  revision: number,
  text: string,
) {
  return (
    a.documentId === id &&
    a.revision === revision &&
    a.text === text &&
    Array.from(text).slice(a.from, a.to).join("") === a.quote
  );
}
export const marks = Array.from({ length: 26 }, (_, i) =>
  String.fromCharCode(65 + i),
);
const escapeICS = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
export function calendar(p: {
  id: string;
  title: string;
  location: string;
  starts: string;
  ends: string;
}) {
  const stamp = (s: string) => {
    const d = new Date(s);
    if (!Number.isFinite(d.getTime())) throw Error("日時が不正です");
    return d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  };
  if (new Date(p.ends) <= new Date(p.starts))
    throw Error("終了は開始より後にしてください");
  const start = stamp(p.starts),
    end = stamp(p.ends);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pokeca Note//JA",
    "BEGIN:VEVENT",
    `UID:${p.id}@pokeca-note.local`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeICS(p.title)}`,
    `LOCATION:${escapeICS(p.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  // UTF-8 octet folding (RFC5545), continuation includes its leading space.
  const folded = lines.flatMap((line) => {
    const out: string[] = [];
    let chunk = "";
    let count = 0;
    for (const char of line) {
      const n = new TextEncoder().encode(char).length;
      if (count + n > 74) {
        out.push(chunk);
        chunk = " ";
        count = 1;
      }
      chunk += char;
      count += n;
    }
    out.push(chunk);
    return out;
  });
  return {
    ics: folded.join("\r\n") + "\r\n",
    google:
      "https://calendar.google.com/calendar/render?" +
      new URLSearchParams({
        action: "TEMPLATE",
        text: p.title,
        location: p.location,
        dates: `${start}/${end}`,
      }),
  };
}
export function plainText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; content?: unknown[] };
  return n.text ?? (n.content ?? []).map(plainText).join("\n");
}

export type Scene = {
  id: string;
  game: string;
  player: string;
  turn: string;
  time?: string;
  action?: string;
  inference?: string;
  alternative?: string;
  discussion?: string;
};
export const sceneText = (scene: Partial<Scene>) =>
  [scene.action, scene.inference, scene.alternative, scene.discussion]
    .map((v) => v ?? "")
    .join("\n");
export const sceneContext = (scene: Partial<Scene>) => ({
  game: scene.game ?? "",
  player: scene.player ?? "",
  turn: scene.turn ?? "",
});
export function sceneBoundary(thread: Row, scene: Partial<Scene> | undefined) {
  const context = thread.scene_context as Record<string, string> | null;
  return Boolean(
    scene &&
    thread.scene_id === scene.id &&
    context &&
    ["game", "player", "turn"].every(
      (k) => context[k] === scene[k as keyof Scene],
    ),
  );
}
export function makeAnchor(
  documentId: string,
  revision: number,
  text: string,
  quote: string,
): Anchor | null {
  const from = quote ? text.indexOf(quote) : -1;
  if (from < 0 || text.indexOf(quote, from + 1) >= 0) return null;
  const start = Array.from(text.slice(0, from)).length;
  return {
    documentId,
    revision,
    from: start,
    to: start + Array.from(quote).length,
    quote,
    text,
  };
}

// Practice themes may contain private multi-line planning notes.
export function practiceCalendar(p: Parameters<typeof calendar>[0]) {
  return calendar({ ...p, title: "ポケカ練習会" });
}
