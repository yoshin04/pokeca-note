import { URL } from "node:url";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";
import console from "node:console";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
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
const options = { auth: { persistSession: false, autoRefreshToken: false } },
  admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options),
  anonymous = createClient(status.API_URL, status.ANON_KEY, options),
  users = [],
  events = [],
  practices = [];
const eid = "99" + Date.now(),
  key = () => crypto.randomUUID();
async function ok(p) {
  const r = await p;
  if (r.error) throw r.error;
  return r.data;
}
async function denied(p) {
  const r = await p;
  assert(r.error || !r.data || r.data.length === 0);
}
const batch = (patch = {}) => [
  {
    eventId: eid,
    date: "2026-12-27",
    title: "fictional integration event",
    format: "スタンダード",
    regulation: "H以降",
    coverage: "上位16",
    results: [
      {
        key: "top16-01",
        rank: 1,
        deckId: "fictional-deck",
        family: "fixture family",
        variant: "基本型",
        cards: null,
        sources: [
          {
            url: "https://example.invalid/source-a",
            rawClassification: "raw fixture",
          },
        ],
        ...patch,
      },
    ],
  },
];
try {
  const clients = [];
  for (let i = 0; i < 4; i++) {
    const email = `metagame-${key()}@example.invalid`,
      password = key() + "Aa1!";
    const u = (
      await ok(
        admin.auth.admin.createUser({ email, password, email_confirm: true }),
      )
    ).user;
    users.push(u.id);
    await ok(
      admin
        .from("profiles")
        .update({
          role: i === 0 ? "admin" : i === 1 ? "core" : "guest",
          status: i === 3 ? "pending" : "active",
        })
        .eq("id", u.id),
    );
    const c = createClient(status.API_URL, status.ANON_KEY, options);
    await ok(c.auth.signInWithPassword({ email, password }));
    clients.push(c);
  }
  const [owner, core, guest, pending] = clients;
  await denied(anonymous.rpc("metagame_snapshot", {}));
  await denied(anonymous.from("metagame_events").select("*"));
  await denied(pending.rpc("metagame_snapshot", {}));
  await denied(
    core.rpc("import_metagame", { request_key: key(), payload: batch() }),
  );
  await denied(
    guest.rpc("import_metagame", { request_key: key(), payload: batch() }),
  );
  const request = key();
  assert.equal(
    (
      await ok(
        owner.rpc("import_metagame", {
          request_key: request,
          payload: batch(),
        }),
      )
    ).status,
    "success",
  );
  events.push(eid);
  assert.equal(
    (
      await ok(
        owner.rpc("import_metagame", {
          request_key: request,
          payload: batch(),
        }),
      )
    ).replayed,
    true,
  );
  const second = batch({
    sources: [
      {
        url: "https://example.invalid/source-b",
        rawClassification: "other raw",
      },
    ],
  });
  assert.equal(
    (
      await ok(
        owner.rpc("import_metagame", { request_key: key(), payload: second }),
      )
    ).status,
    "success",
  );
  let snapshot = await ok(core.rpc("metagame_snapshot", {}));
  let event = snapshot.events.find((e) => e.eventId === eid);
  assert.equal(event.results.length, 1);
  assert.equal(event.results[0].sources.length, 2);
  assert.equal(snapshot.history.length, 0);
  assert((await ok(owner.rpc("metagame_snapshot", {}))).history.length >= 2);
  const before = JSON.stringify(event);
  assert.equal(
    (
      await ok(
        owner.rpc("import_metagame", {
          request_key: key(),
          payload: batch({ deckId: "conflicting-deck" }),
        }),
      )
    ).status,
    "failed",
  );
  snapshot = await ok(owner.rpc("metagame_snapshot", {}));
  assert.equal(
    JSON.stringify(snapshot.events.find((e) => e.eventId === eid)),
    before,
  );
  assert(snapshot.lastFailure);
  assert(snapshot.history.some((h) => h.status === "failed"));
  const invalid = batch({
    cards: [{ cardId: "a", name: "fictional card", count: 59 }],
  });
  assert.equal(
    (
      await ok(
        owner.rpc("import_metagame", { request_key: key(), payload: invalid }),
      )
    ).status,
    "failed",
  );
  await denied(
    core.from("metagame_events").update({ data: {} }).eq("event_id", eid),
  );
  const full = batch({
    cards: [{ cardId: "a", name: "fictional card", count: 60 }],
  });
  assert.equal(
    (
      await ok(
        owner.rpc("import_metagame", { request_key: key(), payload: full }),
      )
    ).status,
    "success",
  );
  event = (await ok(core.rpc("metagame_snapshot", {}))).events.find(
    (e) => e.eventId === eid,
  );
  assert.equal(event.results[0].cards[0].count, 60);
  const practice = await ok(
    owner.rpc("create_practice", {
      payload: {
        title: "metagame fixture practice",
        location: "fixture",
        starts: new Date(Date.now() + 86400000).toISOString(),
        ends: new Date(Date.now() + 90000000).toISOString(),
        environment_id: "00000000-0000-0000-0000-000000000001",
      },
    }),
  );
  practices.push(practice);
  await ok(
    owner
      .from("participants")
      .insert({ practice_id: practice, user_id: users[1] }),
  );
  const args = {
    target: practice,
    selected_family: "fixture family",
    selected_variant: "",
    starts: "2026-12-21",
    ends: "2026-12-27",
    format_name: "スタンダード",
    regulation_name: "H以降",
    coverage_name: "上位16",
  };
  const [one, two] = await Promise.all([
    ok(core.rpc("add_metagame_practice_target", args)),
    ok(core.rpc("add_metagame_practice_target", args)),
  ]);
  assert.equal(one, two);
  assert.equal(
    (await ok(core.rpc("my_metagame_practice_targets", {}))).length,
    1,
  );
  await denied(guest.rpc("add_metagame_practice_target", args));
  assert.equal(
    (await ok(guest.rpc("my_metagame_practice_targets", {}))).length,
    0,
  );
  await ok(guest.rpc("remove_metagame_practice_target", { target: one }));
  assert.equal(
    (await ok(core.rpc("my_metagame_practice_targets", {}))).length,
    1,
  );
  await ok(core.rpc("remove_metagame_practice_target", { target: one }));
  assert.equal(
    (await ok(core.rpc("my_metagame_practice_targets", {}))).length,
    0,
  );
  console.log(
    "Metagame isolated Auth/REST: admin import, active/pending/anonymous gates, provenance dedup, idempotency, failed snapshot preservation, 60-card coverage, own attended target/cancel passed",
  );
} finally {
  if (events.length)
    await ok(admin.from("metagame_events").delete().in("event_id", events));
  if (practices.length)
    await ok(admin.from("practices").delete().in("id", practices));
  if (users.length)
    await ok(admin.from("metagame_imports").delete().in("created_by", users));
  for (const id of users) await ok(admin.auth.admin.deleteUser(id));
}
