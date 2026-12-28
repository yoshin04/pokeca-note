import {
  normalize,
  mergeEvents,
  type Event,
  type Observation,
} from "../../domain/metagame/metagame";
const canonical = (event: Event) =>
  normalize(
    event.results.flatMap((result) =>
      result.sources.map(
        (source) => ({ ...event, ...result, ...source }) as Observation,
      ),
    ),
  ).events[0];
function comparison(previous: Event | undefined, candidate: Event) {
  if (!previous) return "ready";
  try {
    const old = canonical(previous);
    return JSON.stringify(mergeEvents([old], [canonical(candidate)])[0]) ===
      JSON.stringify(old)
      ? "duplicate"
      : "ready";
  } catch {
    return "conflict";
  }
}
import type { StoredRecord } from "../../application/records/stored-record";
import { fictionalMetagame, demoMetagame } from "./demoMetagame";
export function demoCollection(
  action: string,
  args: Record<string, unknown>,
  state: Record<string, StoredRecord[]>,
  id: () => string,
) {
  const p = state.profiles.find((p) => p.id === "demo");
  if (!p || p.role !== "admin" || (p.status && p.status !== "active"))
    throw Error("管理者としてのログインが必要です。");
  const runs = (state.collection_runs ??= []),
    candidates = (state.collection_candidates ??= []);
  if (action === "status")
    return {
      simulation: true,
      automationConfigured: true,
      manualConfigured: true,
      runtime: { enabled: false, last_seen: null, next_planned: null },
      lastSuccess:
        state.metagame_imports?.filter((x) => x.status === "success").at(-1)
          ?.created_at ?? null,
      runs,
      candidates: candidates.filter(
        (c) => c.run_id === (args.run || runs[0]?.id),
      ),
    };
  if (action === "enqueue") {
    if (
      args.url &&
      !/^https:\/\/(pokecabook\.com\/archives\/\d+\/?|pokekameshi\.com\/cityleague\d{8}\/)$/.test(
        String(args.url),
      )
    )
      throw Error("対応する大会ページURLを入力してください。");
    const existing = runs.find((r) => r.request === args.request);
    if (existing) return { run: existing.id, status: existing.status };
    const run = id(),
      now = new Date().toISOString();
    const facts = fictionalMetagame()
      .slice(0, 2)
      .map((x) => x.data as Event);
    const next = facts.map((payload, i) => {
      const previous = state.metagame_events?.find(
        (e) => (e.data as Event).eventId === payload.eventId,
      )?.data as Event | undefined;
      const status = comparison(previous, payload);
      return {
        id: id(),
        run_id: run,
        event_id: payload.eventId,
        label: "【架空】確認用大会" + (i + 1),
        payload,
        status,
        previous: previous ?? null,
        issues: status === "conflict" ? ["existing_conflict"] : [],
        registered: 0,
        duplicates: status === "duplicate" ? payload.results.length : 0,
      };
    });
    state.collection_runs = [
      {
        id: run,
        request: args.request,
        kind: "manual",
        status: next.some((c) => ["ready", "conflict"].includes(c.status))
          ? "review"
          : "completed",
        created_at: now,
        failures: [],
        summary: {
          registered: 0,
          duplicates: next.reduce((n, c) => n + c.duplicates, 0),
          review: next.filter((c) => ["ready", "conflict"].includes(c.status))
            .length,
          events: next.length,
        },
      },
      ...runs,
    ];
    state.collection_candidates = [...next, ...candidates];
    return { run, status: "review" };
  }
  if (action === "confirm") {
    const selected = candidates.filter((c) =>
      (args.candidates as string[]).includes(c.id),
    );
    if (
      !selected.length ||
      selected.some(
        (c) =>
          c.run_id !== args.run ||
          !["ready", "registered", "duplicate", "supplemented"].includes(
            String(c.status),
          ),
      )
    )
      throw Error("登録対象を確認してください。");
    const pending = selected.filter((c) => c.status === "ready");
    if (!pending.length) return { status: "success", replayed: true };
    const before = new Map(
      pending.map((c) => [
        (c.payload as Event).eventId,
        JSON.stringify(
          state.metagame_events?.find(
            (e) => (e.data as Event).eventId === (c.payload as Event).eventId,
          )?.data
            ? canonical(
                state.metagame_events.find(
                  (e) =>
                    (e.data as Event).eventId === (c.payload as Event).eventId,
                )!.data as Event,
              )
            : undefined,
        ),
      ]),
    );
    const result = demoMetagame(
      "import_metagame",
      { request_key: args.request, payload: pending.map((c) => c.payload) },
      state,
      id,
    ) as { status: string };
    if (result.status === "success")
      for (const c of pending) {
        const old = (c.previous as Event | null)?.results ?? [];
        c.duplicates = (c.payload as Event).results.filter((r) =>
          old.some((x) => x.deckId === r.deckId),
        ).length;
        c.registered =
          (c.payload as Event).results.length - Number(c.duplicates);
        c.status = c.registered
          ? "registered"
          : before.get((c.payload as Event).eventId) ===
              JSON.stringify(
                state.metagame_events?.find(
                  (e) =>
                    (e.data as Event).eventId === (c.payload as Event).eventId,
                )?.data,
              )
            ? "duplicate"
            : "supplemented";
      }
    state.collection_candidates = candidates;
    const r = runs.find((r) => r.id === args.run);
    if (r) {
      const related = candidates.filter((c) => c.run_id === r.id);
      r.status = related.some((c) => c.status === "ready")
        ? "review"
        : "completed";
      r.summary = {
        registered: related.reduce((n, c) => n + Number(c.registered), 0),
        review: related.filter((c) => c.status === "ready").length,
      };
    }
    state.collection_runs = runs;
    return result;
  }
  throw Error("unsupported demo collection operation");
}
