import { describe, expect, it } from "vitest";
import {
  anchorValid,
  makeAnchor,
  marks,
  sceneBoundary,
} from "../domain/domain";
import { calendar, practiceCalendar } from "./calendarExport";
describe("safety primitives", () => {
  it("anchors never silently move across edits or documents", () => {
    const a = {
      documentId: "a",
      revision: 1,
      from: 0,
      to: 2,
      quote: "対面",
      text: "対面考察",
    };
    expect(anchorValid(a, "a", 1, "対面考察")).toBe(true);
    expect(anchorValid(a, "b", 1, "対面考察")).toBe(false);
    expect(anchorValid(a, "a", 2, "対面考察")).toBe(false);
    expect(anchorValid(a, "a", 1, "別の対面考察")).toBe(false);
  });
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
  it("marks stop at Z and preserve old environment data", () => {
    expect(marks).toHaveLength(26);
    expect(marks.at(-1)).toBe("Z");
    const old = { marks: ["H", "I", "J"] };
    const next = { ...old, marks: ["Y", "Z"] };
    expect(old.marks).toEqual(["H", "I", "J"]);
    expect(next.marks).toEqual(["Y", "Z"]);
  });
});

describe("scene boundaries", () => {
  it("does not bind identical text across game, viewpoint, or turn", () => {
    const scene = { id: "a", game: "1", player: "A", turn: "1" };
    const t = {
      id: "thread",
      scene_id: "a",
      scene_context: { game: "1", player: "A", turn: "1" },
    };
    expect(sceneBoundary(t, scene)).toBe(true);
    for (const next of [
      { ...scene, id: "b" },
      { ...scene, game: "2" },
      { ...scene, player: "B" },
      { ...scene, turn: "2" },
      undefined,
    ])
      expect(sceneBoundary(t, next)).toBe(false);
  });
  it("supports Unicode and rejects repeated quotes", () => {
    const a = makeAnchor("d", 1, "😀行動\n推測", "行動");
    expect(a?.from).toBe(1);
    expect(anchorValid(a!, "d", 1, "😀行動\n推測")).toBe(true);
    expect(makeAnchor("d", 1, "行動と行動", "行動")).toBeNull();
  });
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
