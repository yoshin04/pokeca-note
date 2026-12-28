import { describe, it, expect } from "vitest";
import {
  normalize,
  mergeEvents,
  aggregate,
  comparison,
  adoption,
  diffLists,
  cardList,
  previousWindow,
  type Observation,
  type Window,
} from "./metagame";
const row = (patch: Partial<Observation> = {}): Observation => ({
  eventId: "1170207",
  date: "2026-12-27",
  title: "札幌・架空fixture",
  format: "スタンダード",
  regulation: "H以降",
  coverage: "上位16",
  key: "top16-01",
  rank: 1,
  deckId: "fictional-a",
  family: "A",
  variant: "基本型",
  cards: null,
  url: "https://pokecabook.com/archives/fictional",
  rawClassification: "raw A",
  ...patch,
});
const w: Window = {
  from: "2026-12-21",
  to: "2026-12-27",
  format: "スタンダード",
  regulation: "H以降",
  coverage: "上位16",
};
describe("metagame identity and provenance", () => {
  it("keeps both known official events at32results rather than64source observations", () => {
    const observations: Observation[] = [];
    for (const eventId of ["1170207", "1170203"])
      for (let i = 1; i <= 16; i++)
        for (const host of ["pokecabook.com", "pokekameshi.com"])
          observations.push(
            row({
              eventId,
              key: `top16-${String(i).padStart(2, "0")}`,
              rank: i,
              deckId: `fictional-${i}`,
              url: `https://${host}/fictional-${eventId}`,
            }),
          );
    const data = normalize(observations);
    expect(data.events.flatMap((e) => e.results)).toHaveLength(32);
    expect(
      data.events.flatMap((e) => e.results.flatMap((r) => r.sources)),
    ).toHaveLength(64);
  });

  it("deduplicates two sources by official event plus result and keeps raw labels", () => {
    const x = normalize([
      row(),
      row({
        url: "https://pokekameshi.com/fictional/",
        rawClassification: "別のraw A",
      }),
    ]);
    expect(x.events).toHaveLength(1);
    expect(x.events[0].results).toHaveLength(1);
    expect(x.events[0].results[0].sources).toHaveLength(2);
    expect(mergeEvents(x.events, x.events)).toEqual(x.events);
  });
  it("never merges different official events even if decks match", () =>
    expect(normalize([row(), row({ eventId: "1170203" })]).events).toHaveLength(
      2,
    ));
  it("rejects conflicting identity, classification, metadata and repeated deck identity", () => {
    for (const patch of [
      { deckId: "other" },
      { family: "B" },
      { title: "other" },
      { key: "top16-02" },
    ])
      expect(() => normalize([row(), row(patch)])).toThrow();
  });
  it("excludes article introduction rows before aggregation", () =>
    expect(
      normalize([row(), row({ recordKind: "article", eventId: "" })]).excluded,
    ).toBe(1));
  it("keeps unknown classification literal instead of guessing", () =>
    expect(
      normalize([row({ family: "分類未確定", variant: "" })]).events[0]
        .results[0].family,
    ).toBe("分類未確定"));
  it("validates dates, URL schemes, counts and identifiers", () => {
    for (const patch of [
      { date: "2026-02-30" },
      { url: "javascript:alert(1)" },
      { url: "https://user:password@example.com" },
      { rank: 0 },
      { rank: 1.5 },
      { eventId: "no-official-id" },
    ])
      expect(() => normalize([row(patch)])).toThrow();
  });
});
describe("denominators and construction coverage", () => {
  const list = [
      { cardId: "a", name: "A", count: 58 },
      { cardId: "b", name: "B", count: 2 },
    ],
    now = [
      { cardId: "a", name: "A", count: 56 },
      { cardId: "b", name: "B", count: 4 },
    ];
  const events = normalize([
    row({ date: "2026-12-20", eventId: "9000000", cards: list }),
    row({ cards: now }),
    row({ key: "top16-02", rank: 2, deckId: "fictional-b", family: "B" }),
    row({
      key: "top16-03",
      rank: 3,
      deckId: "fictional-c",
      variant: "別型",
      cards: null,
    }),
  ]).events;
  it("uses matching periods, format, regulation and coverage", () => {
    expect(previousWindow(w)).toMatchObject({
      from: "2026-12-14",
      to: "2026-12-20",
    });
    expect(aggregate(events, w).total).toBe(3);
    expect(aggregate(events, { ...w, coverage: "上位8" }).total).toBe(0);
    expect(aggregate(events, { ...w, format: "エクストラ" }).total).toBe(0);
  });
  it("uses all observed results for share and only complete lists for adoption", () => {
    const a = adoption(events, w, "A", "基本型");
    expect(a.now.rows).toHaveLength(1);
    expect(a.now.complete).toHaveLength(1);
    expect(a.cards.find((c) => c.cardId === "b")).toMatchObject({
      share: 100,
      delta: 0,
    });
    expect(aggregate(events, w).groups[0].share).toBeCloseTo(200 / 3);
  });
  it("does not treat missing lists as zero adoption or mix variants", () => {
    const a = adoption(events, w, "A", "別型");
    expect(a.now.rows).toHaveLength(1);
    expect(a.now.complete).toHaveLength(0);
    expect(a.cards).toEqual([]);
  });
  it("keeps a missing previous period distinct from zero share", () => {
    const result = comparison(events, {
      ...w,
      from: "2026-12-01",
      to: "2026-12-07",
    });
    expect(result.current.total).toBe(0);
    expect(result.groups).toEqual([]);
    const only = normalize([row()]).events;
    expect(comparison(only, w).groups[0].delta).toBe(null);
  });
  it("marks small samples as reference and computes percentage points", () => {
    const g = comparison(events, w).groups[0];
    expect(g.reference).toBe(true);
    expect(g.delta).toBeCloseTo(-100 / 3);
  });
  it("compares 60-card lists with balanced additions/removals", () => {
    const d = diffLists(list, now);
    expect(d.replacements).toBe(2);
    expect(d.rows.reduce((n, c) => n + c.delta, 0)).toBe(0);
  });
  it("rejects incomplete, duplicate or fractional lists", () => {
    for (const cards of [
      [{ cardId: "a", name: "A", count: 59 }],
      [
        { cardId: "a", name: "A", count: 30 },
        { cardId: "a", name: "A", count: 30 },
      ],
      [{ cardId: "a", name: "A", count: 60.5 }],
    ])
      expect(() => cardList(cards)).toThrow();
    expect(cardList(null)).toBe(null);
  });
  it("shares ties in ranking", () => {
    const e = normalize([
      row(),
      row({ key: "2", deckId: "other", family: "B" }),
    ]).events;
    expect(comparison(e, w).groups.map((g) => g.rank)).toEqual([1, 1]);
  });
});

it("never compares a truncated boundary or treats its missing coverage as zero share", () => {
  const e = normalize([
    row(),
    row({ eventId: "9000000", date: "2026-12-20" }),
  ]).events;
  expect(aggregate(e, { ...w, completeFrom: "2026-12-22" }).available).toBe(
    false,
  );
  const c = comparison(e, { ...w, completeFrom: "2026-12-21" });
  expect(c.current.total).toBe(1);
  expect(c.previous.available).toBe(false);
  expect(c.groups[0].delta).toBe(null);
  expect(c.groups[0].previousRank).toBe(null);
});

it("does not compare a28-day period against only two observed weeks", () => {
  const obs: Observation[] = [];
  for (let i = 0; i < 6; i++)
    obs.push(
      row({
        eventId: String(9000000 + i),
        date: new Date(Date.parse("2026-12-27") - i * 7 * 86400000)
          .toISOString()
          .slice(0, 10),
      }),
    );
  const x = comparison(normalize(obs).events, { ...w, from: "2026-11-30" });
  expect(x.current.total).toBe(4);
  expect(x.previous.total).toBe(2);
  expect(x.currentObserved).toBe(true);
  expect(x.previousObserved).toBe(false);
  expect(x.groups[0].delta).toBe(null);
  expect(x.groups[0].previousRank).toBe(null);
});
