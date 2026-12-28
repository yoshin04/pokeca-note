import {
  mergeEvents,
  normalize,
  type Event,
  type Observation,
} from "../../domain/metagame/metagame";
import type { StoredRecord } from "../../application/records/stored-record";
export function demoMetagame(
  name: string,
  args: Record<string, unknown>,
  state: Record<string, StoredRecord[]>,
  id: () => string,
) {
  const profile = state.profiles.find((p) => p.id === "demo");
  if (!profile || (profile.status && profile.status !== "active"))
    throw Error("forbidden");
  const runs = (state.metagame_imports ??= []),
    events = (state.metagame_events ??= []),
    targets = (state.metagame_practice_targets ??= []);
  if (name === "metagame_snapshot")
    return {
      events: events.map((e) => e.data),
      truncated: false,
      lastSuccess:
        runs.filter((r) => r.status === "success").at(-1)?.created_at ?? null,
      lastFailure:
        runs.filter((r) => r.status === "failed").at(-1)?.created_at ?? null,
      history: profile.role === "admin" ? [...runs].reverse().slice(0, 20) : [],
    };
  if (name === "import_metagame") {
    if (profile.role !== "admin") throw Error("forbidden");
    const fingerprint = JSON.stringify(args.payload),
      prior = runs.find((r) => r.id === args.request_key);
    if (prior) {
      if (prior.fingerprint !== fingerprint)
        throw Error("request key conflict");
      return { ...prior, replayed: true };
    }
    try {
      const incoming = args.payload as Event[];
      const checked = normalize(
        incoming.flatMap((e) =>
          e.results.flatMap((r) =>
            r.sources.map(
              (source) => ({ ...e, ...r, ...source }) as Observation,
            ),
          ),
        ),
      ).events;
      const merged = mergeEvents(
        events.map((e) => e.data as Event),
        checked,
      );
      state.metagame_events = merged.map((data) => {
        const old = events.find((e) => e.id === data.eventId);
        return {
          id: data.eventId,
          data,
          revision: old
            ? Number(old.revision) +
              (JSON.stringify(old.data) === JSON.stringify(data) ? 0 : 1)
            : 1,
          updated_at:
            JSON.stringify(old?.data) === JSON.stringify(data)
              ? old?.updated_at
              : new Date().toISOString(),
        };
      });
      const result = {
        id: String(args.request_key),
        fingerprint,
        status: "success",
        created_at: new Date().toISOString(),
      };
      runs.push(result);
      return result;
    } catch {
      const result = {
        id: String(args.request_key),
        fingerprint,
        status: "failed",
        errorCode: "40001",
        created_at: new Date().toISOString(),
      };
      runs.push(result);
      return result;
    }
  }
  if (name === "my_metagame_practice_targets")
    return targets.filter(
      (t) =>
        t.user_id === "demo" && (!args.target || t.practice_id === args.target),
    );
  if (name === "remove_metagame_practice_target") {
    state.metagame_practice_targets = targets.filter(
      (t) => t.id !== args.target || t.user_id !== "demo",
    );
    return null;
  }
  if (name === "add_metagame_practice_target") {
    const practice = state.practices.find((p) => p.id === args.target);
    if (
      !practice ||
      Date.parse(String(practice.starts)) < Date.now() ||
      !state.participants.some(
        (p) => p.practice_id === args.target && p.user_id === "demo",
      )
    )
      throw Error("forbidden");
    const evidence = events
      .map((e) => e.data as Event)
      .filter(
        (e) =>
          e.date >= String(args.starts) &&
          e.date <= String(args.ends) &&
          e.format === args.format_name &&
          e.regulation === args.regulation_name &&
          e.coverage === args.coverage_name &&
          e.results.some(
            (r) =>
              r.family === args.selected_family &&
              (!args.selected_variant || r.variant === args.selected_variant),
          ),
      );
    if (!evidence.length) throw Error("no evidence");
    const prior = targets.find(
      (t) =>
        t.user_id === "demo" &&
        t.practice_id === args.target &&
        t.family === args.selected_family &&
        t.variant === args.selected_variant,
    );
    if (prior) return prior.id;
    const key = id();
    targets.push({
      id: key,
      user_id: "demo",
      practice_id: args.target,
      family: args.selected_family,
      variant: args.selected_variant,
      evidence: {
        from: args.starts,
        to: args.ends,
        format: args.format_name,
        regulation: args.regulation_name,
        coverage: args.coverage_name,
        eventIds: evidence.map((e) => e.eventId),
      },
      created_at: new Date().toISOString(),
    });
    return key;
  }
  throw Error("Unknown metagame operation");
}
export function fictionalMetagame(): StoredRecord[] {
  const today = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Tokyo" }),
  );
  today.setHours(12, 0, 0, 0);
  const daysAgo = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  return Array.from({ length: 6 }, (_, week) => {
    const current = week === 0,
      results = Array.from({ length: 16 }, (_, i) => ({
        key: `place-${i + 1}`,
        rank: i + 1,
        deckId: `fictional-${week}-${i}`,
        family: i < (current ? 8 : 5) ? "架空ドラパルト" : "架空リザードン",
        variant: "基本型",
        cards:
          i === 15
            ? null
            : [
                {
                  cardId: "base",
                  name: "架空の基本カード",
                  count: current ? 56 : 58,
                },
                {
                  cardId: "support",
                  name: "架空の補助カード",
                  count: current ? 4 : 2,
                },
              ],
        sources: [
          {
            url: `https://example.invalid/events/${9000000 + week}`,
            rawClassification:
              i < (current ? 8 : 5)
                ? "架空ドラパルト 基本型"
                : "架空リザードン 基本型",
          },
        ],
      }));
    const data: Event = {
      eventId: String(9000000 + week),
      date: daysAgo(1 + week * 7),
      title: `【架空】週次大会${week + 1}`,
      format: "スタンダード",
      regulation: "H以降",
      coverage: "上位16",
      results,
    };
    return {
      id: data.eventId,
      data,
      revision: 1,
      updated_at: new Date().toISOString(),
    };
  });
}
