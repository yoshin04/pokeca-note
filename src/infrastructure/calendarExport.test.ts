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
