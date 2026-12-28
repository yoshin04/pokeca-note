const { Request, Response, structuredClone, queueMicrotask, URL } = globalThis;
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import https from "node:https";
import { sourceURL, robotsAllows } from "./source-policy.mjs";
import { publicIPv4, boundedFetch } from "./safe-fetch.mjs";
import { parseArticle, parseFeed, parseOfficialCards } from "./parse.mjs";
import { combineReceipts, collect, selectCandidates } from "./engine.mjs";
import { runScheduledCollector } from "./run.mjs";
import { collectionControl } from "./control.mjs";
const ranks = [1, 2, 4, 4, 8, 8, 8, 8, 16, 16, 16, 16, 16, 16, 16, 16];
const root = "https://pokekameshi.com/cityleague20261227/";
function article({
  event = "1170207",
  missing = false,
  extra = "",
  source = "meshi",
} = {}) {
  return `<html><head><meta property="article:published_time" content="2026-12-27T01:00:00Z"></head><body><article><h1>シティリーグ12/27 結果</h1><a href="https://www.pokemon-card.com/deck/confirm.html/deckID/introduction/">紹介</a><div class="entry-content"><h2>架空の会場</h2><a href="https://players.pokemon-card.com/event/detail/${event}/result">公式結果</a>${ranks
    .slice(0, missing ? 15 : 16)
    .map(
      (r, i) =>
        `<figure class="o_${String(r).padStart(3, "0")}"><a href="https://www.pokemon-card.com/deck/confirm.html/deckID/fixture-${i}/"><img alt="${source === "book" ? "" : `${r === 1 ? "優勝" : r === 2 ? "準優勝" : "ベスト" + r} 架空分類のデッキリスト`}"/></a><figcaption>${r === 1 ? "優勝" : r === 2 ? "準優勝" : "TOP" + r}</figcaption></figure>`,
    )
    .join("")}${extra}</div></article></body></html>`;
}
test("strict source URL allowlist rejects alternate protocol, credentials, port, IP, encoded path and redirects targets", () => {
  for (const u of [
    "http://pokecabook.com/archives/1",
    "https://pokecabook.com:443/archives/1",
    "https://a@pokecabook.com/archives/1",
    "https://pokecabook.com.evil/archives/1",
    "https://127.0.0.1/archives/1",
    "https://[::1]/archives/1",
    "https://pokecabook.com/archives/%31",
    "https://pokecabook.com/archives/1?url=x",
    "https://pokecabook.com/archives/1#x",
    "https://pokecabook.com/foo/../archives/1",
    "https://pokekameshi.com/wp-admin/",
    "https://pokekameshi.com/cityleague20261227/9/",
  ])
    assert.throws(() => sourceURL(u));
  assert.equal(sourceURL(root).source, "meshi");
  assert.equal(sourceURL("https://pokecabook.com/archives/123").source, "book");
});
test("public IPv4 permits public DNS only, rejects loopback/private/link-local/shared/multicast/mapped IPv6", () => {
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "100.64.0.1",
    "224.0.0.1",
    "::1",
    "::ffff:127.0.0.1",
    "2001:db8::1",
  ])
    assert(!publicIPv4(ip));
  assert(publicIPv4("1.1.1.1"));
});
test("robots longest rule, named agent, wildcards and explicit allow are enforced without regex execution", () => {
  assert(!robotsAllows("User-agent: *\nDisallow: /private", "/private/x"));
  assert(
    robotsAllows(
      "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php",
      "/wp-admin/admin-ajax.php",
    ),
  );
  assert(
    !robotsAllows(
      "User-agent: *\nAllow: /\nUser-agent: pokeca-note\nDisallow: /archives/",
      "/archives/1",
    ),
  );
  assert(!robotsAllows("User-agent: *\nDisallow: /*?s=*$", "/?s=abc"));
  assert(robotsAllows("User-agent: *\nDisallow: /?s=*", "/archives/1"));
});
test("adapters retain explicit tied ranks and raw sources; introduction and embedded posts excluded", () => {
  const parsed = parseArticle(
    article({
      extra:
        '<blockquote><a href="https://www.pokemon-card.com/deck/confirm.html/deckID/post/">post</a></blockquote>',
    }),
    root,
  );
  assert.equal(parsed.events[0].results.length, 16);
  assert.deepEqual(
    parsed.events[0].results.map((r) => r.rank),
    ranks,
  );
  assert.equal(parsed.events[0].results[0].family, "架空分類");
  assert.equal(parsed.events[0].issues.length, 0);
  assert(!JSON.stringify(parsed).includes("introduction"));
});
test("same official event/deck ID merges book+meshi into16 results, second event remains16; no classification inference", () => {
  const b = parseArticle(
      article({ source: "book" }),
      "https://pokecabook.com/archives/123",
    ),
    m = parseArticle(article(), root),
    other = parseArticle(article({ event: "1170203" }), root);
  const rows = combineReceipts([...b.events, ...m.events, ...other.events]);
  assert.equal(rows.length, 2);
  assert.equal(
    rows.reduce((n, c) => n + c.event.results.length, 0),
    32,
  );
  assert.equal(rows[0].event.results[0].sources.length, 2);
  assert.equal(rows[0].issues.length, 0);
  assert(
    combineReceipts(b.events)[0].issues.includes("classification_missing"),
  );
});
test("partial16, conflicting rank/type and regulation outside dated evidence require review", () => {
  assert(
    parseArticle(article({ missing: true }), root).events[0].issues.includes(
      "incomplete_results",
    ),
  );
  const a = parseArticle(article(), root).events[0],
    b = structuredClone(a);
  b.results[0].rank = 2;
  assert(combineReceipts([a, b])[0].issues.includes("source_conflict"));
  a.date = "2025-01-01";
  assert(combineReceipts([a])[0].issues.includes("regulation_unknown"));
});
test("feed emits target links only, no body; unknown URL and junior topics excluded", () => {
  const r = parseFeed(
    `<rss><channel><item><title>シティリーグ</title><link>${root}</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate><description>private article body</description></item><item><title>シティリーグ</title><link>https://evil.example/</link></item><item><title>ジュニア シティリーグ</title><link>${root}</link></item></channel></rss>`,
    "meshi",
  );
  assert.equal(r.length, 1);
  assert(!JSON.stringify(r).includes("private article body"));
});
test("official60 parser reads card facts but never runs JS; missing names and non60 stay unavailable", () => {
  const hidden = ["pke", "gds", "tool", "tech", "sup", "sta", "ene", "ajs"]
    .map(
      (k, i) => `<input id="deck_${k}" value="${i === 0 ? "123_60_1" : ""}">`,
    )
    .join("");
  const data =
    hidden +
    `<script>globalThis.hacked=true;PCGDECK.searchItemNameAlt[123]='架空カード';</script>`;
  assert.equal(parseOfficialCards(data)[0].count, 60);
  assert.equal(globalThis.hacked, undefined);
  assert.throws(() => parseOfficialCards(data.replace("123_60", "123_59")));
  assert.throws(() => parseOfficialCards(hidden));
});
test("bounded transport consumes budget before DNS and sends no authorization/cookie; redirect, huge and timeouts fail", async (t) => {
  let requestOptions,
    requests = 0;
  const patch = t.mock.method(https, "get", (url, options, callback) => {
    requests++;
    requestOptions = options;
    const req = new EventEmitter();
    req.destroy = () => {};
    queueMicrotask(() => {
      const res = new EventEmitter();
      res.statusCode = 302;
      res.headers = { location: "http://127.0.0.1/" };
      res.resume = () => {};
      callback(res);
    });
    return req;
  });
  let budget = 0;
  await assert.rejects(
    boundedFetch(root, {
      consume: async () => {
        budget++;
      },
    }),
    /source_http_302/,
  );
  assert.equal(budget, 1);
  assert.equal(requests, 1);
  assert.equal(requestOptions.agent, false);
  assert(
    !Object.keys(requestOptions.headers).some((h) =>
      /authorization|cookie|referer/i.test(h),
    ),
  );
  await assert.rejects(
    boundedFetch(root, {
      consume: async () => {
        throw Error("budget");
      },
    }),
    /budget/,
  );
  assert.equal(requests, 1);
  patch.mock.restore();
});
test("collector discovery is bounded, only complete candidates become ready and no DB import happens during fetch", async () => {
  let requests = 0;
  const response = await collect(
    { kind: "daily", knownEventIds: [], recentPages: [] },
    {
      now: Date.parse("2026-12-28"),
      pause: async () => {},
      consume: async () => {
        requests++;
      },
      fetchPage: async (url, { consume }) => {
        await consume();
        if (url.endsWith("/robots.txt")) return "User-agent: *\nAllow: /";
        if (url.endsWith("/feed/"))
          return `<rss><item><title>シティリーグ</title><link>${root}</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate></item></rss>`;
        return article();
      },
    },
  );
  assert.equal(response.records.length, 1);
  assert.equal(response.records[0].issues.length, 0);
  assert.equal(response.records[0].event.results[0].cards, null);
  assert(requests < 10);
});
const env = {
  COLLECTION_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  COLLECTION_PUBLISHABLE_KEY: "public",
  METAGAME_COLLECTION_ENABLED: "true",
};
const auth = {
  Authorization: "Bearer " + "a".repeat(24),
  "Content-Type": "application/json",
  Origin: "https://fixture.pages.dev",
};
test("control plane requires same origin, admin RPC before queue, bounded body and no GitHub credential", async () => {
  const calls = [];
  const fake = async (url, options) => {
    calls.push({ url, options });
    if (
      url.includes("collection_status") ||
      url.includes("collection_authorize")
    )
      return Response.json({ runs: [], candidates: [] });
    if (url.includes("collection_enqueue"))
      return Response.json("11111111-1111-4111-8111-111111111111");
    throw Error("unexpected");
  };
  const request = (body) =>
    new Request("https://fixture.pages.dev/api/metagame/collection", {
      method: "POST",
      headers: auth,
      body: JSON.stringify(body),
    });
  let r = await collectionControl(
    request({
      action: "enqueue",
      request: "22222222-2222-4222-8222-222222222222",
      url: root,
    }),
    env,
    fake,
  );
  assert.equal(r.status, 202);
  assert.equal(calls.length, 2);
  assert(calls.every((c) => c.url.startsWith(env.COLLECTION_SUPABASE_URL)));
  assert(calls[1].url.endsWith("collection_enqueue"));
  r = await collectionControl(
    new Request("https://fixture.pages.dev/api/metagame/collection", {
      method: "POST",
      headers: { ...auth, Origin: "https://evil.example" },
      body: "{}",
    }),
    env,
    fake,
  );
  assert.equal(r.status, 403);
  r = await collectionControl(
    request({
      action: "enqueue",
      request: "22222222-2222-4222-8222-222222222222",
      url: "http://127.0.0.1",
    }),
    env,
    fake,
  );
  assert.equal(r.status, 400);
});
test("non-admin, missing auth and disabled/missing server setup never dispatch or expose status", async () => {
  let calls = 0;
  const denied = async () => {
    calls++;
    return Response.json({ code: "42501" }, { status: 403 });
  };
  let r = await collectionControl(
    new Request("https://fixture.pages.dev/api/metagame/collection"),
    env,
    denied,
  );
  assert.equal(r.status, 401);
  assert.equal(calls, 0);
  r = await collectionControl(
    new Request("https://fixture.pages.dev/api/metagame/collection", {
      headers: auth,
    }),
    env,
    denied,
  );
  assert.equal(r.status, 403);
  assert.equal(calls, 1);
  r = await collectionControl(
    new Request("https://fixture.pages.dev/api/metagame/collection", {
      headers: auth,
    }),
    {},
    denied,
  );
  assert.equal(r.status, 503);
  assert.equal(calls, 1);
});
test("HTTP body ceiling and wall timeout cancel the request without retry", async (t) => {
  let mode = "large",
    destroyed = 0;
  t.mock.method(https, "get", (_url, _options, callback) => {
    const req = new EventEmitter();
    req.destroy = () => {
      destroyed++;
    };
    if (mode === "large")
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = 200;
        res.headers = { "content-type": "text/html", "content-length": "1001" };
        res.resume = () => {};
        callback(res);
      });
    return req;
  });
  await assert.rejects(
    boundedFetch(root, { consume: async () => {}, maxBytes: 1000 }),
    /response_too_large/,
  );
  mode = "delay";
  await assert.rejects(
    boundedFetch(root, { consume: async () => {}, timeoutMs: 10 }),
    /fetch_timeout/,
  );
  assert.equal(destroyed, 2);
});
test("January publication resolves December result date from recent dated metadata, without year guessing beyond window", () => {
  const page = article({ source: "book" })
    .replace("2026-12-27T01:00:00Z", "2027-01-01T01:00:00Z")
    .replace("シティリーグ12/27", "シティリーグ12/31");
  assert.equal(
    parseArticle(page, "https://pokecabook.com/archives/123").date,
    "2026-12-31",
  );
  assert.throws(
    () =>
      parseArticle(
        page.replace("12/31", "10/31"),
        "https://pokecabook.com/archives/123",
      ),
    /event_date_unknown/,
  );
});
test("provider refusal stops further attempts for that source during run", async () => {
  const hit = [];
  await collect(
    { kind: "retry", retryURLs: [root, root + "2/"] },
    {
      pause: async () => {},
      consume: async () => {},
      fetchPage: async (url) => {
        hit.push(url);
        if (url.endsWith("robots.txt")) return "User-agent: *\nAllow: /";
        throw Error("source_refused");
      },
    },
  );
  assert.equal(hit.length, 2);
});
test("pinned DNS lookup rejects mixed public/private and never returns an internal address", async (t) => {
  const dns = await import("node:dns");
  const { pinnedLookup } = await import("./safe-fetch.mjs");
  const rows = [
    { address: "1.1.1.1", family: 4 },
    { address: "127.0.0.1", family: 4 },
  ];
  t.mock.method(dns.default, "lookup", (_host, _options, callback) =>
    callback(null, rows),
  );
  await assert.rejects(
    new Promise((resolve, reject) =>
      pinnedLookup("pokecabook.com", { all: true }, (e, value) =>
        e ? reject(e) : resolve(value),
      ),
    ),
    /unsafe_dns/,
  );
});
test("retry of failed discovery re-fetches only that source feed, then candidate pages", async () => {
  const hit = [];
  const result = await collect(
    { kind: "retry", retryURLs: ["https://pokekameshi.com/feed/"] },
    {
      now: Date.parse("2026-12-28"),
      pause: async () => {},
      consume: async () => {},
      fetchPage: async (url) => {
        hit.push(url);
        if (url.endsWith("robots.txt")) return "User-agent: *\nAllow: /";
        if (/\/feed\/?$/.test(url))
          return `<rss><item><title>シティリーグ</title><link>${root}</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate></item></rss>`;
        return article();
      },
    },
  );
  assert.equal(result.records.length, 1);
  assert(hit.every((u) => new URL(u).hostname === "pokekameshi.com"));
});

test("related event, heading and image cannot hijack a valid result section", async () => {
  for (const marker of ["blogcard", "wp-block-embed", "related-entries"]) {
    const bait = `<div class="${marker}"><h2>別の記事</h2><a href="https://players.pokemon-card.com/event/detail/9999999/result">関連記事</a><img alt="優勝 別分類のデッキリスト"></div>`;
    const html = article().replace(">公式結果</a>", ">公式結果</a>" + bait);
    const parsed = parseArticle(html, root);
    assert.deepEqual(
      parsed.events.map((e) => e.eventId),
      ["1170207"],
    );
    assert.equal(parsed.events[0].results.length, 16);
    assert.equal(parsed.events[0].title, "架空の会場");
    assert.deepEqual(parsed.events[0].issues, []);
    const result = await collect(
      { kind: "manual", source_url: root, knownEventIds: [], recentPages: [] },
      {
        now: Date.parse("2026-12-28"),
        pause: async () => {},
        consume: async () => {},
        fetchPage: async (url) =>
          url.endsWith("robots.txt") ? "User-agent: *\nAllow: /" : html,
      },
    );
    assert.deepEqual(
      result.records.map((r) => r.event.eventId),
      ["1170207"],
    );
    assert.deepEqual(result.records[0].issues, []);
  }
  assert.throws(
    () =>
      parseArticle(
        article().replace('class="entry-content"', 'class="unknown-template"'),
        root,
      ),
    /unsupported_article/,
  );
});

test("scheduled entry processes discovery and a queued URL with a bounded number of claims", async () => {
  const jobs = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      lease: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      kind: "daily",
      knownEventIds: [],
      recentPages: [],
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      lease: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      kind: "manual",
      source_url: root,
    },
    null,
  ];
  let claims = 0,
    stores = 0;
  const answer = await runScheduledCollector(
    { ...env, COLLECTION_SERVICE_KEY: "isolated-service" },
    {
      now: Date.parse("2026-12-28"),
      pause: async () => {},
      rpcFetch: async (url, options) => {
        assert(url.startsWith(env.COLLECTION_SUPABASE_URL + "/rest/v1/rpc/"));
        if (url.endsWith("collection_claim")) {
          claims++;
          return Response.json(jobs.shift());
        }
        if (url.endsWith("collection_consume"))
          return new Response(null, { status: 204 });
        if (url.endsWith("collection_store")) {
          stores++;
          assert.equal(JSON.parse(options.body).records.length, 1);
          return Response.json({ registered: 16 });
        }
        throw Error("unexpected");
      },
      fetchPage: async (url, { consume }) => {
        await consume();
        return url.endsWith("robots.txt")
          ? "User-agent: *\nAllow: /"
          : /\/feed\/?$/.test(url)
            ? `<rss><item><title>シティリーグ</title><link>${root}</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate></item></rss>`
            : article();
      },
    },
  );
  assert.equal(claims, 3);
  assert.equal(stores, 2);
  assert.equal(answer.runs.length, 3);
});

test("book discovery uses its fixed slashless canonical feed without following redirects", async () => {
  assert.equal(sourceURL("https://pokecabook.com/feed", "feed").source, "book");
  assert.equal(
    sourceURL("https://pokecabook.com/feed/", "feed").source,
    "book",
  ); // Historical failure reference only.
  assert.throws(() => sourceURL("https://pokekameshi.com/feed", "feed"));
  const requested = [];
  await collect(
    { kind: "daily", knownEventIds: [], recentPages: [] },
    {
      now: Date.parse("2026-12-28"),
      pause: async () => {},
      consume: async () => {},
      fetchPage: async (url) => {
        requested.push(url);
        return url.endsWith("robots.txt")
          ? "User-agent: *\nAllow: /"
          : "<rss><channel/></rss>";
      },
    },
  );
  assert(requested.includes("https://pokecabook.com/feed"));
  assert(!requested.includes("https://pokecabook.com/feed/"));
});
test("forty-event cap progresses to unseen events on rescan and reports omitted scope", async () => {
  const many = (offset) =>
    `<article><h1>シティリーグ12/27</h1><div class="entry-content">${Array.from({ length: 30 }, (_, i) => article({ event: String(7100000 + offset + i) }).match(/<div class="entry-content">([\s\S]*)<\/div><\/article>/)[1]).join("")}</div></article>`;
  const body = [many(0), many(30)];
  const fetchPage = async (url) =>
    url.endsWith("robots.txt")
      ? "User-agent: *\nAllow: /"
      : /\/feed\/?$/.test(url)
        ? url.includes("pokecabook")
          ? "<rss><channel/></rss>"
          : `<rss><item><title>シティリーグ</title><link>${root}</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate></item><item><title>シティリーグ</title><link>https://pokekameshi.com/cityleague20261226/</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate></item></rss>`
        : body[url === root ? 0 : 1];
  const deps = {
    now: Date.parse("2026-12-28"),
    pause: async () => {},
    consume: async () => {},
    fetchPage,
  };
  const first = await collect(
    { kind: "daily", knownEventIds: [], recentPages: [] },
    deps,
  );
  assert.equal(first.records.length, 40);
  assert(first.records.every((r) => !r.issues.length));
  assert(
    first.failures.some(
      (f) => f.reason === "event_limit" && f.omittedEvents === 20 && !f.url,
    ),
  );
  const known = first.records.map((r) => r.event.eventId),
    next = await collect(
      { kind: "daily", knownEventIds: known, recentPages: [] },
      deps,
    );
  assert.equal(
    next.records.filter((r) => !known.includes(r.event.eventId)).length,
    20,
  );
  assert.equal(
    new Set([...known, ...next.records.map((r) => r.event.eventId)]).size,
    60,
  );
});

test("one provider's pagination cannot starve the other provider's first article", async () => {
  const urls = [];
  await collect(
    { kind: "daily", knownEventIds: [], recentPages: [] },
    {
      now: Date.parse("2026-12-28"),
      pause: async () => {},
      consume: async () => {},
      fetchPage: async (url) => {
        if (url.endsWith("robots.txt")) return "User-agent: *\nAllow: /";
        if (/\/feed\/?$/.test(url)) {
          const link = url.includes("pokecabook")
            ? "https://pokecabook.com/archives/123"
            : root;
          return `<rss><item><title>シティリーグ</title><link>${link}</link><pubDate>Sun, 27 Dec 2026 00:00:00 GMT</pubDate></item></rss>`;
        }
        urls.push(url);
        return article({
          extra: Array.from(
            { length: 7 },
            (_, i) =>
              `<a class="post-page-numbers" href="${root}${i + 2}/">${i + 2}</a>`,
          ).join(""),
        });
      },
    },
  );
  assert.equal(urls[0], root);
  assert.equal(urls[1], "https://pokecabook.com/archives/123");
});

test("unseen review event reaches the candidate set ahead of forty known duplicates", () => {
  const row = (id, issues = []) => ({
    event: { eventId: String(id), date: "2026-12-27", results: [] },
    issues,
  });
  const known = Array.from({ length: 40 }, (_, i) => row(7200000 + i));
  const review = row(7300000, ["classification_missing"]);
  const selected = selectCandidates(
    [...known, review],
    known.map((r) => r.event.eventId),
    {},
  );
  assert.equal(selected.length, 40);
  assert(selected.includes(review));
  assert.equal(selected.filter((r) => !r.issues.length).length, 39);
});
test("persisted candidate history prevents category starvation with many unresolved and known results", () => {
  const row = (id, issues = []) => ({
    event: { eventId: String(id), date: "2026-12-27", results: [] },
    issues,
  });
  const normal = Array.from({ length: 45 }, (_, i) => row(7400000 + i)),
    review = Array.from({ length: 45 }, (_, i) =>
      row(7500000 + i, ["classification_missing"]),
    ),
    old = Array.from({ length: 45 }, (_, i) => row(7600000 + i));
  const known = new Set(old.map((r) => r.event.eventId)),
    processed = {},
    seen = new Set();
  for (let run = 1; run <= 4; run++) {
    const selected = selectCandidates(
      [...normal, ...review, ...old],
      [...known],
      processed,
    );
    assert.equal(selected.length, 40);
    assert(selected.some((r) => r.issues.length));
    assert(selected.some((r) => old.includes(r)));
    for (const r of selected) {
      seen.add(r.event.eventId);
      processed[r.event.eventId] = new Date(
        Date.parse("2026-12-28") + run * 1000,
      ).toISOString();
      if (!r.issues.length) known.add(r.event.eventId);
    }
  }
  assert.equal(seen.size, 135);
  assert(normal.every((r) => known.has(r.event.eventId)));
  assert.equal(
    selectCandidates(
      [...normal, ...review, ...old],
      [...known],
      processed,
    ).filter((r) => r.issues.length).length,
    20,
  );
});
