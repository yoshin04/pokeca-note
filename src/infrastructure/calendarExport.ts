import {
  calendarDisclosure,
  assertPracticeRange,
} from "../domain/practices/practice";
const escapeICS = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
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
  assertPracticeRange(p.starts, p.ends);
  const start = stamp(p.starts),
    end = stamp(p.ends);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pokeca Note//JA",
    "BEGIN:VEVENT",
    `UID:${escapeICS(p.id)}@pokeca-note.local`,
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
// Practice themes may contain private multi-line planning notes.
export function practiceCalendar(p: Parameters<typeof calendar>[0]) {
  return calendar({ ...calendarDisclosure(p), title: "ポケカ練習会" });
}
