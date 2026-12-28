import { readFileSync } from "node:fs";
import process from "node:process";
import { URL } from "node:url";
import console from "node:console";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
const s = JSON.parse(
  process.env.POKECA_LOCAL_STATUS_FILE
    ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
    : execFileSync("npx", ["supabase", "status", "-o", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
);
assert.equal(new URL(s.API_URL).hostname, "127.0.0.1");
const opt = { auth: { persistSession: false, autoRefreshToken: false } },
  root = createClient(s.API_URL, s.SERVICE_ROLE_KEY, opt),
  ids = [];
let doc;
async function ok(p) {
  const r = await p;
  if (r.error) throw r.error;
  return r.data;
}
async function denied(p) {
  const r = await p;
  assert.ok(r.error, "expected rejection");
}
try {
  const actors = [];
  for (let i = 0; i < 6; i++) {
    const email = `membership-${randomUUID()}@example.invalid`,
      password = randomUUID() + "Aa1!";
    const u = await ok(
      root.auth.admin.createUser({ email, password, email_confirm: true }),
    );
    ids.push(u.user.id);
    const c = createClient(s.API_URL, s.ANON_KEY, opt);
    await ok(c.auth.signInWithPassword({ email, password }));
    actors.push(c);
  }
  const [admin, pending, other, bound, expired, suspended] = actors;
  assert.equal(
    (
      await ok(
        root.from("profiles").select("role,status").eq("id", ids[0]).single(),
      )
    ).status,
    "pending",
  );
  await denied(admin.rpc("admin_members"));
  await denied(pending.rpc("create_member_invite", {}));
  await ok(
    root
      .from("profiles")
      .update({ role: "admin", status: "active" })
      .eq("id", ids[0]),
  );
  doc = await ok(
    root
      .from("documents")
      .insert({
        publication_state: "published",
        owner: ids[0],
        title: "membership secret",
        kind: "matchup",
        scope: "core",
        body: {},
        plain: "secret",
        environment_id: "00000000-0000-0000-0000-000000000001",
      })
      .select("id")
      .single(),
  );
  assert.deepEqual(await ok(pending.from("documents").select("id")), []);
  assert.deepEqual(await ok(pending.from("deck_types").select("id")), []);
  assert.equal((await ok(pending.from("profiles").select("id"))).length, 1);
  await denied(pending.rpc("admin_members"));
  await denied(pending.rpc("set_role", { target: ids[1], value: "admin" }));
  await denied(pending.rpc("create_practice", { payload: {} }));
  await denied(
    admin.rpc("admin_manage_member", { target: ids[0], action: "suspend" }),
  );
  await denied(
    admin.rpc("admin_manage_member", {
      target: ids[0],
      action: "role",
      value: "guest",
    }),
  );
  const invite = await ok(
    admin.rpc("create_member_invite", { invite_role: "core", hours: 1 }),
  );
  assert.match(invite.token, /^[a-f0-9]{64}$/);
  assert.deepEqual(await ok(pending.from("member_invites").select("*")), []);
  const list = await ok(admin.rpc("admin_invites"));
  assert.equal(JSON.stringify(list).includes(invite.token), false);
  assert.equal(JSON.stringify(list).includes("token_hash"), false);
  const race = await Promise.all([
    pending.rpc("accept_member_invite", { token: invite.token }),
    other.rpc("accept_member_invite", { token: invite.token }),
  ]);
  assert.equal(race.filter((r) => !r.error).length, 1);
  const winner = race[0].error ? other : pending,
    winnerId = race[0].error ? ids[2] : ids[1];
  await denied(winner.rpc("accept_member_invite", { token: invite.token }));
  assert.equal((await ok(winner.from("documents").select("id"))).length, 1);
  await ok(
    admin.storage
      .from("study-images")
      .upload(`${doc.id}/membership.png`, Uint8Array.from([137, 80, 78, 71]), {
        contentType: "image/png",
      }),
  );
  await ok(
    winner.storage
      .from("study-images")
      .createSignedUrl(`${doc.id}/membership.png`, 120),
  );
  await ok(
    admin.rpc("admin_manage_member", { target: winnerId, action: "suspend" }),
  );
  await denied(
    winner.storage
      .from("study-images")
      .createSignedUrl(`${doc.id}/membership.png`, 120),
  );
  assert.deepEqual(
    await ok(winner.storage.from("study-images").list(doc.id)),
    [],
  );

  assert.deepEqual(await ok(winner.from("documents").select("id")), []);
  await denied(winner.rpc("create_practice", { payload: {} }));
  await ok(
    admin.rpc("admin_manage_member", {
      target: winnerId,
      action: "reactivate",
    }),
  );
  assert.equal((await ok(winner.from("documents").select("id"))).length, 1);
  const invBound = await ok(
    admin.rpc("create_member_invite", {
      invite_role: "guest",
      hours: 1,
      target: ids[3],
    }),
  );
  await denied(expired.rpc("accept_member_invite", { token: invBound.token }));
  await ok(bound.rpc("accept_member_invite", { token: invBound.token }));
  const invExpired = await ok(admin.rpc("create_member_invite", { hours: 1 }));
  await ok(
    root
      .from("member_invites")
      .update({ expires_at: "2000-01-01" })
      .eq("id", invExpired.id),
  );
  await denied(
    expired.rpc("accept_member_invite", { token: invExpired.token }),
  );
  const revoked = await ok(admin.rpc("create_member_invite", {}));
  await ok(admin.rpc("revoke_member_invite", { target: revoked.id }));
  await denied(expired.rpc("accept_member_invite", { token: revoked.token }));
  await ok(
    admin.rpc("admin_manage_member", { target: ids[5], action: "suspend" }),
  );
  const noRevive = await ok(admin.rpc("create_member_invite", {}));
  await denied(
    suspended.rpc("accept_member_invite", { token: noRevive.token }),
  );
  await ok(
    admin.rpc("admin_manage_member", {
      target: ids[4],
      action: "approve",
      value: "guest",
    }),
  );
  await denied(
    expired.rpc("admin_manage_member", {
      target: winnerId,
      action: "role",
      value: "admin",
    }),
  );
  await ok(
    admin.rpc("admin_manage_member", {
      target: ids[4],
      action: "role",
      value: "core",
    }),
  );
  await denied(
    admin.rpc("admin_manage_member", {
      target: ids[4],
      action: "approve",
      value: "admin",
    }),
  );
  const staleToken = (await admin.auth.getSession()).data.session.access_token;
  await ok(admin.auth.signOut({ scope: "local" }));
  const stale = createClient(s.API_URL, s.ANON_KEY, {
    ...opt,
    global: { headers: { Authorization: `Bearer ${staleToken}` } },
  });
  assert.deepEqual(await ok(stale.from("profiles").select("id")), []);
  assert.deepEqual(await ok(stale.from("documents").select("id")), []);
  await denied(stale.rpc("admin_members"));
  await denied(stale.rpc("create_practice", { payload: {} }));
  await denied(stale.rpc("inspect_member_invite", { token: noRevive.token }));
  await denied(stale.rpc("accept_member_invite", { token: noRevive.token }));
  console.log(
    "membership HTTP PASS: pending isolation, no bootstrap/self promotion, last admin, revoked access JWT refusal, atomic invite race, bound/expired/revoked/reused, approve/role/suspend/reactivate with stale session",
  );
} finally {
  await root.from("member_invites").delete().in("created_by", ids);
  if (doc) {
    await root.storage
      .from("study-images")
      .remove([`${doc.id}/membership.png`]);
    await root.from("documents").delete().eq("id", doc.id);
  }
  for (const id of ids) await root.auth.admin.deleteUser(id);
}
