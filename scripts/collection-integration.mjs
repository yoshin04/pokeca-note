import { runCollector } from "../server/collection/run.mjs";
const { URL, fetch, Request, structuredClone } = globalThis;
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";
import console from "node:console";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { collectionControl } from "../server/collection/control.mjs";
import { collect } from "../server/collection/engine.mjs";
if (!process.env.CI && !process.env.POKECA_LOCAL_STATUS_FILE)
  throw Error("Explicit isolated local status file required");
const status = JSON.parse(
  process.env.POKECA_LOCAL_STATUS_FILE
    ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
    : execFileSync("npx", ["supabase", "status", "-o", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
);
assert.equal(new URL(status.API_URL).hostname, "127.0.0.1");
if (!process.env.CI) assert.equal(new URL(status.API_URL).port, "55421");
const opt = { auth: { persistSession: false, autoRefreshToken: false } },
  service = createClient(status.API_URL, status.SERVICE_ROLE_KEY, opt),
  anon = createClient(status.API_URL, status.ANON_KEY, opt),
  users = [],
  jobs = [],
  events = [],
  imports = [];
const key = () => crypto.randomUUID(),
  eventId = "98" + Date.now();
// The real DB validates page receipts against its current JST date, even with an injected collector clock.
const fixtureNow = Date.now();
const jstDay = (offset) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(fixtureNow + offset * 86400000));
const fixtureDate = jstDay(-1),
  fixtureURL = `https://pokekameshi.com/cityleague${fixtureDate.replaceAll("-", "")}/`;
const alternateURL = `https://pokekameshi.com/cityleague${jstDay(-2).replaceAll("-", "")}/`;
async function ok(p) {
  const r = await p;
  if (r.error)
    throw Error(
      "Isolated operation failed: " + r.error.code + " " + r.error.message,
    );
  return r.data;
}
async function denied(p) {
  const r = await p;
  assert(r.error || !r.data || r.data.length === 0);
}
const web = {
  COLLECTION_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  COLLECTION_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY,
  METAGAME_COLLECTION_ENABLED: "true",
};
let unexpectedRequests = 0;
const fetcher = async (url, options) => {
  if (url.startsWith(web.COLLECTION_SUPABASE_URL))
    return fetch(
      status.API_URL + url.slice(web.COLLECTION_SUPABASE_URL.length),
      options,
    );
  unexpectedRequests++;
  throw Error("No provider or GitHub access allowed from thin API");
};
function request(token, body) {
  return new Request("https://fixture.pages.dev/api/metagame/collection", {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      Origin: "https://fixture.pages.dev",
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
try {
  const clients = [],
    tokens = [];
  for (let i = 0; i < 3; i++) {
    const email = "collection-" + key() + "@example.invalid",
      password = key() + "Aa1!";
    const u = (
      await ok(
        service.auth.admin.createUser({ email, password, email_confirm: true }),
      )
    ).user;
    users.push(u.id);
    await ok(
      service
        .from("profiles")
        .update({
          role: i === 0 ? "admin" : "core",
          status: i === 2 ? "pending" : "active",
        })
        .eq("id", u.id),
    );
    const c = createClient(status.API_URL, status.ANON_KEY, opt);
    const session = await ok(c.auth.signInWithPassword({ email, password }));
    clients.push(c);
    tokens.push(session.session.access_token);
  }
  const [owner, core, pending] = clients;
  for (const c of [anon, core, pending]) {
    await denied(c.rpc("collection_status", {}));
    await denied(c.rpc("collection_claim", {}));
    await denied(c.from("metagame_collection_runs").select("*"));
    await denied(c.from("metagame_collection_candidates").select("*"));
    await denied(c.from("metagame_collection_requests").select("*"));
  }
  for (const token of tokens.slice(1))
    assert.equal(
      (await collectionControl(request(token), web, fetcher)).status,
      403,
    );
  assert.equal(unexpectedRequests, 0);
  const req = key();
  const queued = await collectionControl(
    request(tokens[0], {
      action: "enqueue",
      request: req,
      url: fixtureURL,
    }),
    web,
    fetcher,
  );
  assert.equal(queued.status, 202);
  const job = (await queued.json()).run;
  jobs.push(job);
  assert.equal(unexpectedRequests, 0);
  const ack = await ok(
    owner.rpc("collection_enqueue", {
      request_key: req,
      source_url: fixtureURL,
    }),
  );
  assert.equal(ack, job);
  await denied(core.rpc("collection_consume", { target: job, token: key() }));
  await ok(
    service
      .from("profiles")
      .update({ role: "admin", status: "active" })
      .eq("id", users[2]),
  );
  const aliasA = key(),
    aliasB = key(),
    sameURL = fixtureURL;
  const aliases = await Promise.all(
    [
      owner.rpc("collection_enqueue", {
        request_key: aliasA,
        source_url: sameURL,
      }),
      pending.rpc("collection_enqueue", {
        request_key: aliasB,
        source_url: sameURL,
      }),
    ].map(ok),
  );
  assert.deepEqual(aliases, [job, job]);
  const changedAlias = await pending.rpc("collection_enqueue", {
    request_key: aliasB,
    source_url: alternateURL,
  });
  assert.equal(changedAlias.error?.code, "22023");
  const changedRetry = await pending.rpc("collection_enqueue", {
    request_key: aliasB,
    source_url: sameURL,
    retry_of: key(),
  });
  assert.equal(changedRetry.error?.code, "22023");

  const claim = await ok(
    service.rpc("collection_claim", { target: job, schedule_enabled: false }),
  );
  assert(claim.lease);
  assert.equal(
    await ok(
      service.rpc("collection_claim", { target: job, schedule_enabled: false }),
    ),
    null,
  );
  const ranks = [1, 2, 4, 4, 8, 8, 8, 8, 16, 16, 16, 16, 16, 16, 16, 16];
  const html =
    `<h1>シティリーグ${fixtureDate.slice(5).replace("-", "/")}</h1><div class="entry-content"><h2>架空会場</h2><a href="https://players.pokemon-card.com/event/detail/${eventId}/result">公式結果</a>` +
    ranks
      .map(
        (r, i) =>
          `<figure class="o_${String(r).padStart(3, "0")}"><a href="https://www.pokemon-card.com/deck/confirm.html/deckID/test-${i}/"><img alt="${r === 1 ? "優勝" : r === 2 ? "準優勝" : "ベスト" + r} 架空分類のデッキリスト"/></a></figure>`,
      )
      .join("") +
    "</div>";
  const result = await collect(claim, {
    now: fixtureNow,
    pause: async () => {},
    consume: () =>
      ok(
        service.rpc("collection_consume", { target: job, token: claim.lease }),
      ),
    fetchPage: async (url, { consume }) => {
      await consume();
      return url.endsWith("robots.txt") ? "User-agent: *\nAllow: /" : html;
    },
  });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].issues.length, 0);
  await ok(
    service.rpc("collection_store", {
      target: job,
      token: claim.lease,
      records: result.records,
      failures: result.failures,
      pages: [],
    }),
  );
  assert.equal(
    (
      await ok(
        service.from("metagame_events").select("*").eq("event_id", eventId),
      )
    ).length,
    0,
    "fetch does not register",
  );
  const state = await ok(owner.rpc("collection_status", { target: job }));
  assert.equal(state.candidates.length, 1);
  assert.equal(state.candidates[0].status, "ready");
  assert(!JSON.stringify(state).includes(claim.lease));
  const confirmKey = key();
  imports.push(confirmKey);
  const confirm = {
    action: "confirm",
    run: job,
    candidates: [state.candidates[0].id],
    request: confirmKey,
  };
  assert.equal(
    (await collectionControl(request(tokens[0], confirm), web, fetcher)).status,
    200,
  );
  events.push(eventId);
  const rows = await ok(
    service.from("metagame_events").select("*").eq("event_id", eventId),
  );
  assert.equal(rows[0].data.results.length, 16);
  assert.equal(
    (
      await ok(
        owner.rpc("collection_confirm", {
          target: job,
          candidates: [state.candidates[0].id],
          request_key: confirmKey,
        }),
      )
    ).replayed,
    true,
  );
  assert.equal(
    await ok(
      pending.rpc("collection_enqueue", {
        request_key: aliasB,
        source_url: sameURL,
      }),
    ),
    job,
  );
  await ok(
    service
      .from("profiles")
      .update({ role: "core", status: "pending" })
      .eq("id", users[2]),
  );
  async function daily(records) {
    const id = key();
    jobs.push(id);
    await ok(
      service
        .from("metagame_collection_runs")
        .insert({ id, request_key: "isolated:" + key(), kind: "daily" }),
    );
    const c = await ok(
      service.rpc("collection_claim", { target: id, schedule_enabled: false }),
    );
    assert.equal(typeof c.processedAt?.[eventId], "string");
    const summary = await ok(
      service.rpc("collection_store", {
        target: id,
        token: c.lease,
        records,
        failures: [],
        pages: [],
      }),
    );
    const cs = await ok(owner.rpc("collection_status", { target: id }));
    for (const x of await ok(
      service
        .from("metagame_collection_candidates")
        .select("import_key")
        .eq("run_id", id),
    ))
      imports.push(x.import_key);
    return { id, summary, state: cs };
  }
  const repeated = await daily(result.records);
  assert.equal(repeated.summary.duplicates, 16);
  assert.equal(repeated.summary.registered, 0);
  assert.equal(
    (
      await ok(
        service.from("metagame_events").select("*").eq("event_id", eventId),
      )
    )[0].revision,
    1,
  );
  const changed = structuredClone(result.records);
  changed[0].event.results[0].family = "別の分類";
  const conflict = await daily(changed);
  assert.equal(conflict.state.candidates[0].status, "conflict");
  assert.equal(
    (
      await ok(
        service.from("metagame_events").select("*").eq("event_id", eventId),
      )
    )[0].data.results[0].family,
    "架空分類",
  );
  const nextId = eventId + "1";
  const extra = structuredClone(result.records);
  extra[0].event.eventId = nextId;
  extra[0].event.title = `シティリーグ ${fixtureDate} / 大会${nextId}`;
  const partial = await daily([...changed, ...extra]);
  events.push(nextId);
  assert.equal(partial.summary.registered, 16);
  assert.equal(partial.summary.review, 1);
  assert.equal(
    partial.state.runs.find((r) => r.id === partial.id).status,
    "partial",
  );
  const entryId = key();
  jobs.push(entryId);
  await ok(
    service
      .from("metagame_collection_runs")
      .insert({ id: entryId, request_key: "entry:" + key(), kind: "daily" }),
  );
  const entry = await runCollector(
    {
      METAGAME_COLLECTION_ENABLED: "true",
      COLLECTION_SUPABASE_URL: web.COLLECTION_SUPABASE_URL,
      COLLECTION_SERVICE_KEY: status.SERVICE_ROLE_KEY,
      COLLECTION_RUN_ID: entryId,
    },
    {
      rpcFetch: async (url, opts) => {
        const response = await fetch(
          status.API_URL + url.slice(web.COLLECTION_SUPABASE_URL.length),
          opts,
        );
        if (!response.ok) {
          const failure = await response
            .clone()
            .json()
            .catch(() => ({}));
          throw Error(
            `Isolated collector RPC ${url.split("/").at(-1)}: HTTP ${response.status}, ${failure.code ?? "unknown"}, ${failure.message ?? "request failed"}`,
          );
        }
        return response;
      },
      now: fixtureNow,
      pause: async () => {},
      fetchPage: async (url, { consume }) => {
        await consume();
        if (url.endsWith("robots.txt")) return "User-agent: *\nAllow: /";
        if (/\/feed\/?$/.test(url))
          return `<rss><item><title>シティリーグ</title><link>${fixtureURL}</link><pubDate>${new Date(fixtureDate + "T00:00:00Z").toUTCString()}</pubDate></item></rss>`;
        return html;
      },
    },
  );
  assert.equal(entry.duplicates, 16, JSON.stringify(entry));
  for (const x of await ok(
    service
      .from("metagame_collection_candidates")
      .select("import_key")
      .eq("run_id", entryId),
  ))
    imports.push(x.import_key);
  await ok(
    service.from("profiles").update({ status: "suspended" }).eq("id", users[0]),
  );
  assert.equal(
    (await collectionControl(request(tokens[0]), web, fetcher)).status,
    403,
  );
  await ok(
    service.from("profiles").update({ status: "active" }).eq("id", users[0]),
  );
  await ok(owner.auth.signOut());
  assert.equal(
    (await collectionControl(request(tokens[0]), web, fetcher)).status,
    403,
  );
  console.log(
    "Collection isolated real Auth/REST + thin API: admin/core/pending/suspended/logout, queue/lease/budget, fetch without registration, explicit transaction/retry, daily entry handler automatic16, dedup/conflict/partial preservation passed; all provider traffic injected.",
  );
} finally {
  if (jobs.length) {
    await ok(
      service
        .from("metagame_collection_candidates")
        .delete()
        .in("run_id", jobs),
    );
    await ok(service.from("metagame_collection_runs").delete().in("id", jobs));
  }
  if (events.length)
    await ok(service.from("metagame_events").delete().in("event_id", events));
  if (imports.length)
    await ok(service.from("metagame_imports").delete().in("id", imports));
  if (users.length)
    await ok(service.from("metagame_imports").delete().in("created_by", users));
  for (const id of users) await ok(service.auth.admin.deleteUser(id));
}
