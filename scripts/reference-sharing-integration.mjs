import { readFileSync } from "node:fs";
import process from "node:process";
// Disposable local Auth/REST/Storage integration. Never accepts a cloud target.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import console from "node:console";
import { URL } from "node:url";
const { fetch } = globalThis;
const status = JSON.parse(
  process.env.POKECA_LOCAL_STATUS_FILE
    ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
    : execFileSync("npx", ["supabase", "status", "-o", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 15000,
      }),
);
assert.equal(new URL(status.API_URL).hostname, "127.0.0.1");
const config = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, config);
const users = [],
  documents = [],
  practices = [],
  paths = [];
const env = "00000000-0000-0000-0000-000000000001";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
  "base64",
);
async function ok(p) {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}
async function denied(p) {
  const { data, error } = await p;
  assert.ok(error || !data || data.length === 0);
}
try {
  const clients = [];
  for (let i = 0; i < 4; i++) {
    const email = `reference-${crypto.randomUUID()}@example.invalid`,
      password = crypto.randomUUID() + "Aa1!";
    const user = (
      await ok(
        admin.auth.admin.createUser({ email, password, email_confirm: true }),
      )
    ).user;
    users.push(user.id);
    if (i < 3)
      await ok(
        admin.from("profiles").update({ status: "active" }).eq("id", user.id),
      );
    const c = createClient(status.API_URL, status.ANON_KEY, config);
    await ok(c.auth.signInWithPassword({ email, password }));
    clients.push(c);
  }
  const [owner, guest, outsider, pending] = clients;
  const practice = await ok(
    owner.rpc("create_practice", {
      payload: {
        title: "reference fixture",
        location: "fixture room",
        starts: "2020-01-01T10:00Z",
        ends: "2020-01-01T11:00Z",
        environment_id: env,
      },
    }),
  );
  practices.push(practice);
  await ok(
    owner.from("participants").insert([
      { practice_id: practice, user_id: users[1] },
      { practice_id: practice, user_id: users[3] },
    ]),
  );
  let source = await ok(
    owner
      .from("documents")
      .insert({
        title: "original fixture",
        kind: "video",
        scope: "private",
        environment_id: env,
        body: { type: "doc", content: [] },
        plain: "before",
        metadata: { unifiedBodyVersion: 1 },
      })
      .select()
      .single(),
  );
  documents.push(source.id);
  const path = `${source.id}/${crypto.randomUUID()}`,
    orphan = `${source.id}/${crypto.randomUUID()}`;
  paths.push(path, orphan);
  for (const p of paths)
    await ok(
      owner.storage
        .from("study-images")
        .upload(p, png, { contentType: "image/png" }),
    );
  source = await ok(
    owner
      .from("documents")
      .update({
        body: {
          type: "doc",
          content: [{ type: "image", attrs: { src: path } }],
        },
      })
      .eq("id", source.id)
      .select()
      .single(),
  );
  source = await ok(
    owner.rpc("edit_document", {
      target: source.id,
      expected_revision: source.revision,
      payload: {
        ...source,
        publication_intent: "publish",
        publication_practice: practice,
        request_id: crypto.randomUUID(),
      },
    }),
  );
  const share = {
    source: source.id,
    target: practice,
    expected_revision: source.revision,
  };
  await Promise.all(
    Array.from({ length: 12 }, () =>
      ok(owner.rpc("share_study_reference", share)),
    ),
  );
  assert.equal(
    (
      await ok(
        owner.from("practice_studies").select("*").eq("document_id", source.id),
      )
    ).length,
    1,
  );
  assert.equal(
    (await ok(owner.from("documents").select("*").eq("owner", users[0])))
      .length,
    1,
  );
  assert.equal(
    (await ok(owner.storage.from("study-images").list(source.id))).length,
    2,
  );
  const thread = await ok(
    guest
      .from("threads")
      .insert({ document_id: source.id, practice_id: practice })
      .select()
      .single(),
  );
  await ok(
    guest
      .from("comments")
      .insert({ thread_id: thread.id, body: "practice review" }),
  );
  await denied(guest.from("threads").insert({ document_id: source.id }));
  await denied(outsider.from("documents").select("*").eq("id", source.id));
  await denied(pending.from("documents").select("*").eq("id", source.id));
  await denied(outsider.rpc("share_study_reference", share));
  await denied(pending.rpc("share_study_reference", share));
  const signed = await ok(
    guest.storage.from("study-images").createSignedUrl(path, 30),
  );
  assert.equal((await fetch(signed.signedUrl)).status, 200);
  await denied(guest.storage.from("study-images").createSignedUrl(orphan, 30));
  await denied(outsider.storage.from("study-images").createSignedUrl(path, 30));
  source = await ok(
    owner
      .from("documents")
      .update({ plain: "latest edit" })
      .eq("id", source.id)
      .select()
      .single(),
  );
  assert.equal(
    (await ok(guest.from("documents").select("*").eq("id", source.id).single()))
      .plain,
    "latest edit",
  );
  await ok(
    owner.rpc("unshare_study_reference", {
      source: source.id,
      target: practice,
    }),
  );
  await denied(guest.from("documents").select("*").eq("id", source.id));
  await denied(guest.from("threads").select("*").eq("id", thread.id));
  await denied(guest.storage.from("study-images").createSignedUrl(path, 30));
  await ok(
    owner.rpc("share_study_reference", {
      ...share,
      expected_revision: source.revision,
    }),
  );
  await ok(
    owner.rpc("remove_participant", { target: practice, member: users[1] }),
  );
  await denied(guest.from("documents").select("*").eq("id", source.id));
  await denied(guest.storage.from("study-images").createSignedUrl(path, 30));
  await denied(
    owner.rpc("delete_study", {
      target: source.id,
      expected_revision: source.revision - 1,
      expected_practices: [practice],
    }),
  );
  await ok(owner.storage.from("study-images").createSignedUrl(path, 30));
  await denied(owner.storage.from("study-images").remove([path]));
  await ok(owner.storage.from("study-images").createSignedUrl(path, 30)); // protected against old image-first client
  await ok(
    owner.rpc("delete_study", {
      target: source.id,
      expected_revision: source.revision,
      expected_practices: [practice],
    }),
  );
  await denied(owner.rpc("finish_study_deletion", { target: source.id }));
  await ok(owner.storage.from("study-images").remove(paths));
  await ok(owner.rpc("finish_study_deletion", { target: source.id }));
  console.log(
    "PASS: concurrent reference sharing, latest edit, review isolation, signed image reads/denials, unshare, cancellation, DB-first delete and retryable cleanup",
  );
} finally {
  if (paths.length) await admin.storage.from("study-images").remove(paths);
  if (documents.length) {
    await admin.from("documents").delete().in("id", documents);
    await admin.from("study_deletions").delete().in("id", documents);
  }
  if (practices.length)
    await admin.from("practices").delete().in("id", practices);
  for (const id of users) await admin.auth.admin.deleteUser(id);
}
