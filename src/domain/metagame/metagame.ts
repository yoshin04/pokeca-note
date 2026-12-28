export type Card = { cardId: string; name: string; count: number };
export type Source = { url: string; rawClassification: string };
export type Result = {
  key: string;
  rank: number;
  deckId: string;
  family: string;
  variant: string;
  cards: Card[] | null;
  sources: Source[];
};
export type Event = {
  eventId: string;
  date: string;
  title: string;
  format: string;
  regulation: string;
  coverage: string;
  results: Result[];
};
export type Observation = Omit<Event, "results"> &
  Omit<Result, "sources"> &
  Source & { recordKind?: string };
export type Window = {
  completeFrom?: string;
  from: string;
  to: string;
  format: string;
  regulation: string;
  coverage: string;
};
export const referenceThresholds = { denominator: 50, family: 10 };
const text = (v: unknown, max = 160) => {
  if (
    typeof v !== "string" ||
    !v.trim() ||
    v.length > max ||
    Array.from(v).some((c) => c.charCodeAt(0) < 32)
  )
    throw Error("文字項目が空か長すぎます");
  return v.trim();
};
export function sourceURL(value: unknown) {
  const url = new URL(text(value, 1000));
  if (url.protocol !== "https:" || url.username || url.password || url.hash)
    throw Error("出典は認証情報なしのHTTPS URLにしてください");
  return url.href;
}
export function day(value: unknown) {
  const s = text(value, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    throw Error("日付はYYYY-MM-DDで指定してください");
  return s;
}
export function cardList(input: unknown): Card[] | null {
  if (input === null || input === undefined || input === "") return null;
  if (!Array.isArray(input) || !input.length || input.length > 60)
    throw Error("構築はカードID・名前・枚数を指定してください");
  const seen = new Set<string>();
  const cards = input
    .map((c) => {
      const cardId = text(c.cardId, 80),
        name = text(c.name, 120),
        count = Number(c.count);
      if (
        !/^[A-Za-z0-9_-]+$/.test(cardId) ||
        seen.has(cardId) ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 60
      )
        throw Error("カードIDの重複または枚数が不正です");
      seen.add(cardId);
      return { cardId, name, count };
    })
    .sort((a, b) => a.cardId.localeCompare(b.cardId));
  if (cards.reduce((n, c) => n + c.count, 0) !== 60)
    throw Error("構築は合計60枚が必要です（未取得は空欄）");
  return cards;
}
export function mergeEvents(previous: Event[], incoming: Event[]): Event[] {
  const events = new Map(previous.map((e) => [e.eventId, structuredClone(e)]));
  for (const next of incoming) {
    const old = events.get(next.eventId);
    if (!old) {
      events.set(next.eventId, structuredClone(next));
      continue;
    }
    if (
      ["date", "title", "format", "regulation", "coverage"].some(
        (k) => old[k as keyof Event] !== next[k as keyof Event],
      )
    )
      throw Error("同じ公式イベントIDの集計条件が一致しません");
    for (const result of next.results) {
      const same = old.results.find((r) => r.key === result.key);
      if (
        old.results.some(
          (r) => r.key !== result.key && r.deckId === result.deckId,
        )
      )
        throw Error(
          "同じ公式deckIDの結果識別が異なります。重複を確認してください",
        );
      if (!same) {
        old.results.push(structuredClone(result));
        continue;
      }
      if (
        ["rank", "deckId", "family", "variant"].some(
          (k) => same[k as keyof Result] !== result[k as keyof Result],
        ) ||
        (same.cards &&
          result.cards &&
          JSON.stringify(same.cards) !== JSON.stringify(result.cards))
      )
        throw Error("同じ結果の構築・分類が一致しません。既存値は保持します");
      same.cards ??= result.cards;
      same.sources = Array.from(
        new Map(
          [...same.sources, ...result.sources].map((s) => [
            JSON.stringify(s),
            s,
          ]),
        ).values(),
      ).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    }
    old.results.sort((a, b) => a.key.localeCompare(b.key));
  }
  return [...events.values()].sort((a, b) =>
    a.eventId.localeCompare(b.eventId),
  );
}
export function normalize(input: Observation[]): {
  events: Event[];
  excluded: number;
} {
  if (!Array.isArray(input) || input.length > 4096)
    throw Error("1回の取込は4096行以内にしてください");
  let events: Event[] = [],
    excluded = 0;
  for (const r of input) {
    if (r.recordKind === "article") {
      excluded++;
      continue;
    }
    if (r.recordKind && r.recordKind !== "result")
      throw Error("結果行か記事紹介枠かを指定してください");
    const eventId = text(r.eventId, 20),
      key = text(r.key, 64),
      deckId = text(r.deckId, 100),
      rank = Number(r.rank);
    if (
      !/^\d{4,20}$/.test(eventId) ||
      !/^[A-Za-z0-9_-]+$/.test(key) ||
      !/^[A-Za-z0-9-]+$/.test(deckId) ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      rank > 256
    )
      throw Error("公式eventID・結果識別・順位・deckIDを確認してください");
    const variant = r.variant ? text(r.variant, 120) : "";
    const next: Event = {
      eventId,
      date: day(r.date),
      title: text(r.title),
      format: text(r.format, 40),
      regulation: text(r.regulation, 80),
      coverage: text(r.coverage, 80),
      results: [
        {
          key,
          rank,
          deckId,
          family: text(r.family, 120),
          variant,
          cards: cardList(r.cards),
          sources: [
            {
              url: sourceURL(r.url),
              rawClassification: text(r.rawClassification),
            },
          ],
        },
      ],
    };
    events = mergeEvents(events, [next]);
  }
  if (!events.length) throw Error("取込対象の入賞結果がありません");
  return { events, excluded };
}
export function previousWindow(w: Window): Window {
  const days =
    Math.round((Date.parse(w.to) - Date.parse(w.from)) / 86400000) + 1;
  return {
    ...w,
    from: new Date(Date.parse(w.from) - days * 86400000)
      .toISOString()
      .slice(0, 10),
    to: new Date(Date.parse(w.from) - 86400000).toISOString().slice(0, 10),
  };
}
export function aggregate(
  events: Event[],
  w: Window,
  family?: string,
  variant?: string,
) {
  const available = !w.completeFrom || w.from >= w.completeFrom;
  const selected = available
    ? events.filter(
        (e) =>
          e.date >= w.from &&
          e.date <= w.to &&
          e.format === w.format &&
          e.regulation === w.regulation &&
          e.coverage === w.coverage,
      )
    : [];
  const all = selected.flatMap((e) =>
    e.results.map((r) => ({ ...r, eventId: e.eventId, date: e.date })),
  );
  const rows = all.filter(
    (r) =>
      (!family || r.family === family) &&
      (variant === undefined || r.variant === variant),
  );
  const groups = [...new Set(rows.map((r) => r.family))]
    .map((family) => {
      const count = rows.filter((r) => r.family === family).length;
      return {
        family,
        count,
        share: all.length ? (count / all.length) * 100 : null,
      };
    })
    .sort((a, b) => b.count - a.count || a.family.localeCompare(b.family));
  return {
    available,
    events: selected,
    all,
    rows,
    total: all.length,
    groups,
    complete: rows.filter((r) => r.cards !== null),
  };
}
export function hasWeeklyObservations(events: Event[], w: Window): boolean {
  for (
    let from = w.from;
    from <= w.to;
    from = new Date(Date.parse(from) + 7 * 86400000).toISOString().slice(0, 10)
  ) {
    const to = new Date(
      Math.min(Date.parse(w.to), Date.parse(from) + 6 * 86400000),
    )
      .toISOString()
      .slice(0, 10);
    const sample = aggregate(events, { ...w, from, to });
    if (!sample.available || !sample.total) return false;
  }
  return true;
}
export function comparison(events: Event[], w: Window) {
  const current = aggregate(events, w),
    previous = aggregate(events, previousWindow(w));
  const currentObserved = hasWeeklyObservations(events, w),
    previousObserved = hasWeeklyObservations(events, previousWindow(w));
  return {
    current,
    previous,
    currentObserved,
    previousObserved,
    groups: current.groups.map((g) => {
      const old = previous.groups.find((p) => p.family === g.family);
      return {
        ...g,
        rank: 1 + current.groups.filter((x) => x.count > g.count).length,
        previousRank:
          old && currentObserved && previousObserved
            ? 1 + previous.groups.filter((x) => x.count > old.count).length
            : null,
        delta:
          currentObserved && previousObserved
            ? g.share! - (old?.share ?? 0)
            : null,
        reference:
          current.total < referenceThresholds.denominator ||
          g.count < referenceThresholds.family,
      };
    }),
  };
}
export function adoption(
  events: Event[],
  w: Window,
  family: string,
  variant: string,
) {
  const now = aggregate(events, w, family, variant),
    before = aggregate(events, previousWindow(w), family, variant);
  const periodsObserved =
    hasWeeklyObservations(events, w) &&
    hasWeeklyObservations(events, previousWindow(w));
  const ids = [
    ...new Set(
      [...now.complete, ...before.complete].flatMap((r) =>
        r.cards!.map((c) => c.cardId),
      ),
    ),
  ];
  return {
    now,
    before,
    cards: ids
      .map((cardId) => {
        const card = [...now.complete, ...before.complete]
          .flatMap((r) => r.cards!)
          .find((c) => c.cardId === cardId)!;
        const n = now.complete.filter((r) =>
            r.cards!.some((c) => c.cardId === cardId),
          ).length,
          p = before.complete.filter((r) =>
            r.cards!.some((c) => c.cardId === cardId),
          ).length;
        return {
          cardId,
          name: card.name,
          count: n,
          previousCount: p,
          share: now.complete.length ? (n / now.complete.length) * 100 : null,
          previousShare: before.complete.length
            ? (p / before.complete.length) * 100
            : null,
          delta:
            now.complete.length && before.complete.length && periodsObserved
              ? (n / now.complete.length) * 100 -
                (p / before.complete.length) * 100
              : null,
        };
      })
      .sort(
        (a, b) =>
          (b.share ?? -1) - (a.share ?? -1) || a.cardId.localeCompare(b.cardId),
      ),
  };
}
export function diffLists(before: Card[], now: Card[]) {
  const ids = [...new Set([...before, ...now].map((c) => c.cardId))];
  const rows = ids.map((cardId) => {
    const a = before.find((c) => c.cardId === cardId),
      b = now.find((c) => c.cardId === cardId);
    return {
      cardId,
      name: (b ?? a)!.name,
      before: a?.count ?? 0,
      now: b?.count ?? 0,
      delta: (b?.count ?? 0) - (a?.count ?? 0),
    };
  });
  return {
    rows,
    replacements: rows.reduce((n, c) => n + Math.max(0, c.delta), 0),
  };
}
export const percent = (n: number | null) =>
  n === null ? "—" : `${Number(n.toFixed(1))}%`;
export const points = (n: number | null) =>
  n === null
    ? "比較データなし"
    : `${n > 0 ? "+" : ""}${Number(n.toFixed(1))}pt`;
