import { Buffer } from "node:buffer";
import { sources, sourceURL, robotsAllows } from "./source-policy.mjs";
import { parseArticle, parseFeed, parseOfficialCards } from "./parse.mjs";
const day = (ms) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
export const rules = {
  from: "2026-01-23",
  through: null,
  format: "スタンダード",
  regulation: "H以降",
  coverage: "上位16",
  evidence: "https://www.pokemon-card.com/rules/regulation/",
};
export function combineReceipts(receipts) {
  const byId = new Map();
  for (const receipt of receipts) {
    let e = byId.get(receipt.eventId);
    if (!e) {
      e = {
        event: {
          eventId: receipt.eventId,
          date: receipt.date,
          title: `シティリーグ ${receipt.date} / 大会${receipt.eventId}`,
          format: rules.format,
          regulation:
            receipt.date >= rules.from &&
            (!rules.through || receipt.date <= rules.through)
              ? rules.regulation
              : "",
          coverage: rules.coverage,
          results: [],
        },
        label: receipt.title,
        issues: [],
      };
      byId.set(receipt.eventId, e);
    }
    if (e.event.date !== receipt.date) e.issues.push("event_conflict");
    e.issues.push(
      ...receipt.issues.filter((x) => x !== "classification_missing"),
    );
    for (const r of receipt.results) {
      let old = e.event.results.find((x) => x.deckId === r.deckId);
      if (!old) {
        old = {
          key: "deck-" + r.deckId,
          rank: r.rank,
          deckId: r.deckId,
          family: r.family,
          variant: "",
          cards: null,
          sources: [],
        };
        e.event.results.push(old);
      } else {
        if (
          old.rank !== r.rank ||
          (old.family && r.family && old.family !== r.family)
        )
          e.issues.push("source_conflict");
        old.family ??= r.family;
      }
      const source = { url: r.url, rawClassification: r.rawClassification };
      if (
        !old.sources.some(
          (x) =>
            x.url === source.url &&
            x.rawClassification === source.rawClassification,
        )
      )
        old.sources.push(source);
    }
  }
  for (const e of byId.values()) {
    if (e.event.results.length !== 16) e.issues.push("incomplete_results");
    if (e.event.results.some((r) => !r.family))
      e.issues.push("classification_missing");
    if (!e.event.regulation) e.issues.push("regulation_unknown");
    e.issues = [...new Set(e.issues)];
    e.event.results.sort((a, b) => a.key.localeCompare(b.key));
    for (const r of e.event.results)
      r.sources.sort((a, b) => a.url.localeCompare(b.url));
  }
  return [...byId.values()];
}
/** Bounded fair categories, then least-recently-processed within each category.
 * Missing classification reaches review; known provenance/dedup cannot consume all slots.
 * processedAt is persisted candidate history, never a random/clock-only cursor.
 */
export function selectCandidates(records, knownIds, processedAt, limit = 40) {
  const known = new Set(knownIds),
    groups = [[], [], []];
  const age = (record) =>
    Date.parse(processedAt[record.event.eventId] ?? "") || 0;
  for (const record of records)
    groups[
      record.issues.length ? 1 : known.has(record.event.eventId) ? 2 : 0
    ].push(record);
  for (const group of groups)
    group.sort(
      (a, b) =>
        age(a) - age(b) ||
        b.event.results.reduce((n, r) => n + r.sources.length, 0) -
          a.event.results.reduce((n, r) => n + r.sources.length, 0) ||
        a.event.date.localeCompare(b.event.date) ||
        a.event.eventId.localeCompare(b.event.eventId),
    );
  const selected = [];
  while (selected.length < limit && groups.some((g) => g.length)) {
    for (const group of groups)
      if (group.length && selected.length < limit) selected.push(group.shift());
  }
  return selected;
}
const safeReason = (e) =>
  /^(source_(?:refused|http_\d+)|fetch_timeout|response_too_large|unsafe_dns|challenge_refused|redirect_refused|unexpected_content_type|unsupported_encoding|robots_disallowed|event_date_unknown|unsupported_article|event_boundary_missing|budget_exceeded)$/.test(
    e.message,
  )
    ? e.message
    : "fetch_or_parse_failed";
/** External transport is injected for isolated tests. Every request consumes a persisted DB budget before DNS. */
export async function collect(
  job,
  {
    fetchPage,
    consume,
    now = Date.now(),
    disabledSources = [],
    cardLimit = 0,
    pause = () => new Promise((r) => globalThis.setTimeout(r, 1000)),
  },
) {
  const failures = [],
    receipts = [],
    pages = [],
    robots = new Map(),
    blocked = new Set(),
    queue = [],
    seen = new Set();
  const cutoff = day(now - 3 * 86400000),
    today = day(now);
  let requests = 0,
    bytes = 0,
    exhausted = false;
  async function get(url, purpose = "article") {
    if (++requests > 30 || bytes >= 15_000_000) {
      exhausted = true;
      throw Error("budget_exceeded");
    }
    await pause();
    const html = await fetchPage(url, {
      purpose,
      maxBytes: Math.min(
        purpose.includes("robots") ? 64000 : 3_000_000,
        15_000_000 - bytes,
      ),
      consume,
    });
    bytes += Buffer.byteLength(html);
    return html;
  }
  async function allowed(url, purpose = "article") {
    const u = new globalThis.URL(url),
      source = sourceURL(url, purpose).source;
    if (disabledSources.includes(source) || blocked.has(source))
      throw Error("source_refused");
    try {
      if (!robots.has(u.hostname)) {
        const policy = await get(
          u.origin + "/robots.txt",
          source === "official" ? "official-robots" : "robots",
        );
        robots.set(u.hostname, policy);
      }
      if (!robotsAllows(robots.get(u.hostname), u.pathname))
        throw Error("robots_disallowed");
      return await get(url, purpose);
    } catch (e) {
      if (e.message === "budget_exceeded") exhausted = true;
      if (
        /source_refused|challenge_refused|robots_disallowed|redirect_refused|source_http_3|unsafe_dns|response_too_large/.test(
          e.message,
        )
      )
        blocked.add(source);
      throw e;
    }
  }
  if (job.source_url) queue.push(job.source_url);
  else {
    const discovery = new Set(job.kind === "retry" ? [] : ["meshi", "book"]);
    if (job.kind !== "retry")
      queue.push(...(job.pendingPages ?? []).slice(0, 4));
    if (job.kind === "retry") {
      for (const url of job.retryURLs ?? []) {
        if (typeof url !== "string") continue;
        try {
          queue.push(sourceURL(url).url);
        } catch {
          try {
            discovery.add(sourceURL(url, "feed").source);
          } catch {
            /* Unsupported failure reference is never fetched. */
          }
        }
      }
      if (!queue.length && !discovery.size)
        Object.keys(sources).forEach((s) => discovery.add(s));
    }
    for (const source of discovery) {
      const s = sources[source];
      try {
        if (exhausted) break;
        const feed = await allowed(s.feed, "feed");
        for (const item of parseFeed(feed, source)) {
          const published = Date.parse(item.published);
          if (
            !Number.isFinite(published) ||
            published > now + 86400000 ||
            published < now - 7 * 86400000
          )
            continue;
          queue.push(item.url);
        }
      } catch (e) {
        failures.push({ url: s.feed, reason: safeReason(e) });
      }
    }
    if (job.kind !== "retry") queue.push(...(job.recentPages ?? []));
  }
  const visitedSources = new Set();
  while (queue.length && seen.size < 12 && !exhausted) {
    // Reserve the first article opportunity for each discovered provider before
    // one provider's pagination can exhaust the shared article budget.
    const firstProvider = queue.findIndex((candidate) => {
      try {
        return !visitedSources.has(sourceURL(candidate).source);
      } catch {
        return false;
      }
    });
    const input = queue.splice(firstProvider < 0 ? 0 : firstProvider, 1)[0];
    if (seen.has(input)) continue;
    seen.add(input);
    try {
      const { url, source } = sourceURL(input);
      visitedSources.add(source);
      const parsed = parseArticle(await allowed(url), url);
      if (parsed.date < cutoff || parsed.date > today) {
        if (job.source_url) failures.push({ url, reason: "outside_window" });
        continue;
      }
      pages.push({ url, date: parsed.date });
      receipts.push(...parsed.events);
      for (const next of parsed.pagination) {
        if (next === "unsupported") {
          failures.push({ url, reason: "pagination_unsupported" });
          continue;
        }
        const base = new globalThis.URL(url).pathname
          .replace(/\/[1-8]\/?$/, "/")
          .replace(/\/$/, "");
        if (!new globalThis.URL(next).pathname.startsWith(base + "/")) {
          failures.push({ url, reason: "pagination_unsupported" });
          continue;
        }
        queue.unshift(next);
      }
    } catch (e) {
      if (
        /event_boundary_missing|unsupported_article|classification_unbounded/.test(
          e.message,
        )
      ) {
        try {
          blocked.add(sourceURL(input).source);
        } catch {
          /* Unsupported queued reference is not fetched. */
        }
      }
      failures.push({ url: input, reason: safeReason(e) });
    }
  }
  for (const url of [...new Set(queue)]
    .filter((u) => !seen.has(u))
    .slice(0, Math.max(0, 30 - failures.length)))
    failures.push({
      url,
      reason: exhausted ? "budget_exceeded" : "page_limit",
    });
  let records = combineReceipts(receipts);
  if (records.length > 40)
    failures.push({
      reason: "event_limit",
      omittedEvents: records.length - 40,
    });
  records = selectCandidates(
    records,
    job.knownEventIds ?? [],
    job.processedAt ?? {},
  );
  let cards = 0;
  for (const c of records) {
    if (c.issues.length) continue;
    for (const r of c.event.results) {
      if (cards >= cardLimit) break;
      cards++;
      try {
        const url =
          "https://www.pokemon-card.com/deck/confirm.html/deckID/" + r.deckId;
        r.cards = parseOfficialCards(await allowed(url, "cards"));
      } catch {
        failures.push({
          url: c.event.results[0].sources[0].url,
          reason: "cards_unavailable",
        });
      }
    }
  }
  if (!records.length && !failures.length)
    failures.push({ reason: "no_candidates" });
  return {
    records,
    failures: failures.slice(0, 30),
    pages: pages.slice(0, 20),
    requests,
  };
}
