import { readFileSync } from "node:fs";
import process from "node:process";
// Local-only HTTP round-trip. Test credentials stay in memory.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { URL } from "node:url";
import { Buffer } from "node:buffer";
import crypto from "node:crypto";
import console from "node:console";
const { fetch } = globalThis;
const status = JSON.parse(
  process.env.POKECA_LOCAL_STATUS_FILE
    ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
    : execFileSync("npx", ["supabase", "status", "-o", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
);
assert.equal(new URL(status.API_URL).hostname, "127.0.0.1");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
const ids = [],
  documents = [],
  practices = [],
  decks = [],
  paths = [],
  deckPaths = [];
const env = "00000000-0000-0000-0000-000000000001";
async function ok(request) {
  const result = await request;
  if (result.error) throw result.error;
  return result.data;
}
const png = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
    "base64",
  ),
);
try {
  const clients = [];
  for (let i = 0; i < 3; i++) {
    const email = `local-${crypto.randomUUID()}@example.invalid`,
      password = crypto.randomUUID() + "Aa1!";
    const data = await ok(
      admin.auth.admin.createUser({ email, password, email_confirm: true }),
    );
    ids.push(data.user.id);
    await ok(
      admin
        .from("profiles")
        .update({ status: "active" })
        .eq("id", data.user.id),
    );
    const client = createClient(status.API_URL, status.ANON_KEY, options);
    await ok(client.auth.signInWithPassword({ email, password }));
    clients.push(client);
  }
  const [owner, participant, outsider] = clients;
  const practice = await ok(
    owner.rpc("create_practice", {
      payload: {
        title: "HTTP practice",
        location: "会議室",
        starts: "2026-12-17T10:00:00Z",
        ends: "2026-12-17T12:00:00Z",
        environment_id: env,
      },
    }),
  );
  practices.push(practice);
  await ok(
    owner
      .from("participants")
      .insert({ practice_id: practice, user_id: ids[1] }),
  );
  const deck = await ok(
    owner
      .from("decks")
      .insert({
        family: "ドラパルト",
        variant: "ボム",
        name: "v1",
        mascot: "ド",
        code: "TEST",
        memo: "共有構築メモ",
        environment_id: env,
      })
      .select()
      .single(),
  );
  decks.push(deck.id);
  const deckPath = `${deck.id}/deck.png`;
  deckPaths.push(deckPath);
  await ok(
    owner.storage
      .from("deck-images")
      .upload(deckPath, png, { contentType: "image/png" }),
  );
  await ok(
    owner.from("decks").update({ image_path: deckPath }).eq("id", deck.id),
  );
  let d = await ok(
    owner
      .from("documents")
      .insert({
        title: "HTTP test",
        kind: "video",
        scope: "private",
        environment_id: env,
        body: { type: "doc", content: [] },
        plain: "対面テスト",
        metadata: {
          deck: deck.id,
          scenes: [
            {
              id: "scene-a",
              game: "1",
              player: "A",
              turn: "1",
              action: "行動",
              inference: "推測",
              alternative: "別案",
              discussion: "",
            },
            {
              id: "scene-b",
              game: "2",
              player: "B",
              turn: "1",
              action: "行動",
              inference: "推測",
              alternative: "別案",
              discussion: "",
            },
          ],
        },
      })
      .select()
      .single(),
  );
  documents.push(d.id);
  const path = `${d.id}/test.png`;
  paths.push(path);
  await ok(
    owner.storage
      .from("study-images")
      .upload(path, png, { contentType: "image/png" }),
  );
  d = await ok(
    owner
      .from("documents")
      .update({
        body: {
          type: "doc",
          content: [{ type: "image", attrs: { src: path } }],
        },
      })
      .eq("id", d.id)
      .select()
      .single(),
  );
  assert.equal(
    (await ok(outsider.from("documents").select("*").eq("id", d.id))).length,
    0,
  );
  const ownURL = await ok(
    owner.storage.from("study-images").createSignedUrl(path, 60),
  );
  assert.equal((await fetch(ownURL.signedUrl)).status, 200);
  assert.ok(
    (await participant.storage.from("study-images").createSignedUrl(path, 60))
      .error,
  );
  assert.ok(
    (await outsider.rpc("set_role", { target: ids[2], value: "admin" })).error,
  );
  const sceneAnchor = {
    documentId: d.id,
    revision: d.revision,
    from: 0,
    to: 2,
    quote: "行動",
    text: "行動\n推測\n別案\n",
  };
  const thread = await ok(
    owner
      .from("threads")
      .insert({
        document_id: d.id,
        scene_id: "scene-a",
        scene_context: { game: "1", player: "A", turn: "1" },
        anchor: sceneAnchor,
      })
      .select()
      .single(),
  );
  await ok(
    owner.from("comments").insert({ thread_id: thread.id, body: "場面Aのみ" }),
  );
  assert.ok(
    (
      await owner.from("threads").insert({
        document_id: d.id,
        scene_id: "scene-b",
        scene_context: { game: "1", player: "A", turn: "1" },
        anchor: sceneAnchor,
      })
    ).error,
  );
  assert.equal(
    (await ok(participant.from("threads").select("*").eq("id", thread.id)))
      .length,
    0,
  );
  // The first attempt fails before publication; cancel also removes its staged DB tuple.
  const abandoned = await ok(
    owner.rpc("begin_snapshot", {
      source: d.id,
      target: null,
      expected_revision: d.revision,
    }),
  );
  documents.push(abandoned.id);
  assert.ok(
    (await owner.rpc("finish_snapshot", { target: abandoned.id })).error,
  );
  assert.equal(
    (await ok(participant.from("documents").select("*").eq("id", abandoned.id)))
      .length,
    0,
  );
  const partial = abandoned.files[0];
  paths.push(partial.dest);
  await ok(
    owner.storage
      .from(partial.bucket)
      .copy(partial.src, partial.dest, { destinationBucket: "study-images" }),
  );
  assert.ok(
    (await owner.rpc("finish_snapshot", { target: abandoned.id })).error,
  );
  assert.ok(
    (
      await participant.storage
        .from("study-images")
        .createSignedUrl(partial.dest, 60)
    ).error,
  );
  await ok(
    owner.storage
      .from("study-images")
      .remove(abandoned.files.map((f) => f.dest)),
  );
  await ok(owner.rpc("cancel_snapshot", { target: abandoned.id }));
  const job = await ok(
    owner.rpc("begin_snapshot", {
      source: d.id,
      target: null,
      expected_revision: d.revision,
    }),
  );
  documents.push(job.id);
  assert.equal(job.files.length, 2);
  assert.equal(
    (await ok(participant.from("documents").select("*").eq("id", job.id)))
      .length,
    0,
  );
  assert.ok((await outsider.rpc("finish_snapshot", { target: job.id })).error);
  for (const file of job.files) {
    console.log("Copying", file.bucket);
    paths.push(file.dest);
    await ok(
      owner.storage
        .from(file.bucket)
        .copy(file.src, file.dest, { destinationBucket: "study-images" }),
    );
  }
  await ok(owner.rpc("finish_snapshot", { target: job.id }));
  // Seed an immutable historic fixture; production RPCs no longer create these.
  await ok(
    admin
      .from("documents")
      .update({
        snapshot: true,
        scope: "practice",
        practice_id: practice,
        publication_state: "published",
      })
      .eq("id", job.id),
  );
  const shared = await ok(
    participant.from("documents").select("*").eq("id", job.id).single(),
  );
  assert.notEqual(shared.body.content[0].attrs.src, path);
  assert.ok(shared.metadata.deckSnapshot.image_path.startsWith(job.id + "/"));
  assert.equal(
    (await ok(outsider.from("documents").select("*").eq("id", job.id))).length,
    0,
  );
  assert.ok(
    (
      await owner
        .from("documents")
        .update({ plain: "改変" })
        .eq("id", job.id)
        .select()
        .single()
    ).error,
  );
  assert.ok(
    (
      await owner.rpc("begin_snapshot", {
        source: d.id,
        target: null,
        expected_revision: d.revision - 1,
      })
    ).error,
  );
  // Freeze a construction in the source, then remove its original deck before cloning.
  const frozenPath = `${d.id}/frozen-deck.png`;
  paths.push(frozenPath);
  await ok(
    owner.storage
      .from("deck-images")
      .copy(deckPath, frozenPath, { destinationBucket: "study-images" }),
  );
  d = await ok(
    owner
      .from("documents")
      .update({
        metadata: {
          ...d.metadata,
          deckSnapshot: { ...deck, image_path: frozenPath },
        },
      })
      .eq("id", d.id)
      .select()
      .single(),
  );
  await ok(owner.storage.from("deck-images").remove([deckPath]));
  await ok(owner.from("decks").delete().eq("id", deck.id));
  const clone = await ok(
    owner.rpc("begin_snapshot", {
      source: d.id,
      target: null,
      expected_revision: d.revision,
    }),
  );
  documents.push(clone.id);
  for (const f of clone.files) {
    paths.push(f.dest);
    await ok(
      owner.storage
        .from(f.bucket)
        .copy(f.src, f.dest, { destinationBucket: "study-images" }),
    );
  }
  await ok(owner.rpc("finish_snapshot", { target: clone.id }));
  const cloneDoc = await ok(
    owner.from("documents").select("*").eq("id", clone.id).single(),
  );
  assert.equal(cloneDoc.scope, "private");
  assert.equal(cloneDoc.snapshot, false);
  assert.equal(cloneDoc.metadata.deckSnapshot.name, "v1");
  assert.equal(
    (await ok(participant.from("documents").select("*").eq("id", clone.id)))
      .length,
    0,
  );
  // Original edit/delete and deck deletion cannot break or reveal shared images.
  await ok(
    owner.from("documents").update({ plain: "個人の追記" }).eq("id", d.id),
  );
  assert.equal(
    (
      await ok(
        participant.from("documents").select("*").eq("id", job.id).single(),
      )
    ).plain,
    "対面テスト",
  );
  await ok(
    owner.rpc("delete_study", {
      target: d.id,
      expected_revision: d.revision + 1,
      expected_practices: [],
    }),
  );
  await ok(owner.storage.from("study-images").remove([path, frozenPath]));
  await ok(owner.rpc("finish_study_deletion", { target: d.id }));
  await ok(owner.storage.from("deck-images").remove([deckPath]));
  await ok(owner.from("decks").delete().eq("id", deck.id));
  for (const file of job.files) {
    const signed = await ok(
      participant.storage.from("study-images").createSignedUrl(file.dest, 60),
    );
    assert.equal((await fetch(signed.signedUrl)).status, 200);
    assert.ok(
      (
        await outsider.storage
          .from("study-images")
          .createSignedUrl(file.dest, 60)
      ).error,
    );
  }
  const privateURL = await ok(
    owner.storage.from("study-images").createSignedUrl(clone.files[0].dest, 60),
  );
  assert.equal((await fetch(privateURL.signedUrl)).status, 200);
  const sharedThread = await ok(
    participant
      .from("threads")
      .insert({ document_id: job.id })
      .select()
      .single(),
  );
  await ok(
    participant
      .from("comments")
      .insert({ thread_id: sharedThread.id, body: "共有レビュー" }),
  );
  await ok(
    owner.rpc("remove_participant", { target: practice, member: ids[1] }),
  );
  assert.equal(
    (await ok(participant.from("documents").select("*").eq("id", job.id)))
      .length,
    0,
  );
  assert.equal(
    (
      await ok(
        participant.from("threads").select("*").eq("id", sharedThread.id),
      )
    ).length,
    0,
  );
  assert.ok(
    (
      await participant.storage
        .from("study-images")
        .createSignedUrl(job.files[0].dest, 60)
    ).error,
  );
  console.log(
    "PASS: local Auth/REST, staged image+deck snapshot copies, unpublished/outsider isolation, failed-copy cancellation, immutable snapshot, source edit/delete independence, scene boundaries, participant revocation, Storage signed URL denial",
  );
} finally {
  if (paths.length) await admin.storage.from("study-images").remove(paths);
  if (deckPaths.length)
    await admin.storage.from("deck-images").remove(deckPaths);
  for (const id of documents)
    await admin.from("documents").delete().eq("id", id);
  for (const id of decks) await admin.from("decks").delete().eq("id", id);
  for (const id of practices)
    await admin.from("practices").delete().eq("id", id);
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}
