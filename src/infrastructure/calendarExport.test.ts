import { expect, it } from "vitest";
import { calendar, practiceCalendar } from "./calendarExport";
it("calendar converts JST to UTC and excludes private fields", () => {
  const p = {
    id: "a",
    title: "練習,次回",
    location: "東京\n会議室",
    starts: "2026-12-18T19:00:00+09:00",
    ends: "2026-12-18T21:00:00+09:00",
    body: "SECRET",
    participants: ["SECRET"],
  };
  const c = calendar(p);
  expect(c.ics).toContain("DTSTART:20261218T100000Z");
  expect(c.ics).toContain("DTEND:20261218T120000Z");
  expect(c.ics).not.toContain("SECRET");
  expect(c.google).not.toContain("SECRET");
  expect(c.ics).toContain("練習\\,次回");
  expect(() => calendar({ ...p, ends: p.starts })).toThrow();
});
it("practice calendar never exports multi-line theme details", () => {
  const c = practiceCalendar({
    id: "p",
    title: "調整練習\n非公開:秘密のプラン",
    location: "会議室",
    starts: "2026-12-18T19:00:00+09:00",
    ends: "2026-12-18T21:00:00+09:00",
  });
  expect(c.ics).toContain("SUMMARY:ポケカ練習会");
  expect(c.ics).not.toContain("秘密");
  expect(c.ics).not.toContain("調整練習");
  expect(decodeURIComponent(c.google)).not.toContain("非公開");
});
it("calendar escapes every newline form, folds UTF-8 octets, keeps a stable UID and exports timed events", () => {
  const p = {
    id: "fixture-uid",
    title: "仮の予定",
    location: "仮会場,;\\\r\n二階\r三階\n" + "長い日本語😀".repeat(40),
    starts: "2027-01-04T23:30:00+09:00",
    ends: "2027-01-05T01:00:00+09:00",
  };
  const c = practiceCalendar(p),
    lines = c.ics.split("\r\n");
  expect(c.ics.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  expect(
    lines.every((line) => new TextEncoder().encode(line).length <= 75),
  ).toBe(true);
  const unfolded = c.ics.replaceAll("\r\n ", "");
  expect(unfolded).toContain("DTSTART:20270104T143000Z");
  expect(unfolded).toContain("DTEND:20270104T160000Z");
  expect(unfolded).toContain("UID:fixture-uid@pokeca-note.local");
  expect(unfolded).toContain("仮会場\\,\\;\\\\\\n二階\\n三階\\n");
  expect(unfolded).not.toContain("VALUE=DATE");
  const again = practiceCalendar({ ...p, ends: "2027-01-05T02:00:00+09:00" });
  expect(again.ics).toContain("UID:fixture-uid@pokeca-note.local");
  const u = new URL(c.google);
  expect([...u.searchParams.keys()].sort()).toEqual([
    "action",
    "dates",
    "location",
    "text",
  ]);
  expect(u.searchParams.get("dates")).toBe("20270104T143000Z/20270104T160000Z");
  expect(u.searchParams.get("text")).toBe("ポケカ練習会");
});
it("UID cannot inject another content line", () => {
  const c = calendar({
    id: "id\r\nSUMMARY:injected",
    title: "safe",
    location: "",
    starts: "2027-01-04T00:00:00Z",
    ends: "2027-01-04T01:00:00Z",
  });
  expect(c.ics).not.toContain("\r\nSUMMARY:injected");
  expect(c.ics).toContain("UID:id\\nSUMMARY:injected@pokeca-note.local");
});
