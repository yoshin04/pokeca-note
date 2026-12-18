import { authConfiguration } from "./authConfig";
import { createClient } from "@supabase/supabase-js";
import { pokemonChoices, validatePokemonChoices } from "./pokemon";
import { typeSeeds } from "./deckTypes";
import type { Row } from "./domain";
export const localId = () =>
  globalThis.crypto?.randomUUID?.() ??
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === "x" ? n : (n & 3) | 8).toString(16);
  });
const mode = import.meta.env.VITE_DATA_MODE ?? "demo";
if (!["demo", "supabase"].includes(mode))
  throw Error("VITE_DATA_MODEはdemoまたはsupabaseです");
export const demo = mode === "demo";
export const configurationError = demo
  ? ""
  : authConfiguration(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_ANON_KEY,
    );
export const db =
  demo || configurationError
    ? null
    : createClient(
        import.meta.env.VITE_SUPABASE_URL!,
        import.meta.env.VITE_SUPABASE_ANON_KEY!,
        {
          auth: {
            flowType: "pkce",
            detectSessionInUrl: false,
            persistSession: true,
            autoRefreshToken: true,
          },
        },
      );
const extra: Row = {
  id: "00000000-0000-0000-0000-000000000002",
  name: "エクストラ",
  format: "エクストラ",
  marks: [],
  latest_mark: null,
  starts: "2026-12-17",
};
const initial: Record<string, Row[]> = {
  environments: [
    {
      id: "00000000-0000-0000-0000-000000000001",
      name: "Hレギュ（本人指定）",
      format: "スタンダード",
      latest_mark: "J",
      marks: ["H", "I", "J"],
      starts: "2026-12-17",
    },
    extra,
  ],
  settings: [
    { id: "true", environment_id: "00000000-0000-0000-0000-000000000001" },
  ],
  profiles: [{ id: "demo", role: "admin" }],
};
function local(): Record<string, Row[]> {
  if (!demo)
    throw Error(
      configurationError ||
        "実データ接続を確認してください。デモへは切り替えません。",
    );
  const state = JSON.parse(
    localStorage.getItem("pokeca-demo-v1") || JSON.stringify(initial),
  ) as Record<string, Row[]>;
  if (!state.environments.some((e) => e.format === "エクストラ")) {
    state.environments.push(extra);
    persist(state);
  }
  if (!state.deck_types) {
    state.deck_types = structuredClone(typeSeeds);
    for (const d of state.decks ?? [])
      state.deck_types.push({
        id: d.id,
        owner: d.owner,
        family: d.family,
        variant: d.variant,
        name: d.variant || d.family,
        icon: String(d.mascot || "◈").slice(0, 8),
      });
    persist(state);
  }
  for (const p of state.profiles ?? []) {
    if (!p.status) {
      p.status = p.id === "demo" ? "active" : "pending";
      p.display_name ??= p.id === "demo" ? "デモ管理者" : "デモ参加者";
      persist(state);
    }
  }
  let updated = false;
  for (const type of state.deck_types) {
    const seed = typeSeeds.find(
      (s) =>
        s.id === type.id &&
        s.family === type.family &&
        s.variant === type.variant,
    );
    if (seed && !("pokemon_id" in type)) {
      Object.assign(type, {
        pokemon_id: seed.pokemon_id,
        pokemon_name: seed.pokemon_name,
        pokemon_source: seed.pokemon_source,
        representative_pokemon: seed.representative_pokemon,
      });
      updated = true;
    }
  }
  for (const type of state.deck_types) {
    if (!("representative_pokemon" in type)) {
      type.representative_pokemon = pokemonChoices(type);
      updated = true;
    }
  }
  for (const type of state.deck_types) {
    const first = pokemonChoices(type)[0];
    if (
      type.pokemon_id !== (first?.id ?? null) ||
      type.pokemon_name !== (first?.name ?? null)
    ) {
      Object.assign(type, {
        pokemon_id: first?.id ?? null,
        pokemon_name: first?.name ?? null,
        pokemon_source: first ? "pokeapi-sprites" : null,
      });
      updated = true;
    }
  }
  if (updated) persist(state);
  return state;
}
function persist(state: Record<string, Row[]>) {
  localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
}
export async function list(table: string): Promise<Row[]> {
  if (!db) return local()[table] ?? [];
  const { data, error } = await db.from(table).select("*");
  if (error) throw error;
  return data as Row[];
}
export async function save(table: string, row: Record<string, unknown>) {
  if (table === "deck_types" && row.representative_pokemon !== undefined)
    validatePokemonChoices(row.representative_pokemon);
  if (!db) {
    const state = local();
    const rows = state[table] ?? [];
    const id = String(row.id ?? localId());
    const old = rows.find((r) => r.id === id);
    if (
      table === "documents" &&
      old &&
      row.revision !== undefined &&
      old.revision !== row.revision
    )
      throw Error("別の編集が保存されています。再読込してください");
    if (
      table === "documents" &&
      (row.metadata as Record<string, unknown>)?.unifiedBodyVersion === 1
    ) {
      const metadata = { ...(row.metadata as Record<string, unknown>) };
      const fields = [
        "advantage",
        "unpleasant",
        "response",
        "deepDive",
        "summary",
        "analysis",
        "scenes",
      ];
      if (
        old &&
        fields.some((key) => key in ((old.metadata ?? {}) as object))
      ) {
        state.legacy_archives ??= [];
        if (!state.legacy_archives.some((a) => a.document_id === id))
          state.legacy_archives.push({
            id,
            document_id: id,
            owner: "demo",
            body: structuredClone(old.body),
            plain: old.plain,
            metadata: structuredClone(old.metadata),
            revision: old.revision,
          });
      }
      fields.forEach((key) => delete metadata[key]);
      row = { ...row, metadata };
    }
    if (
      table === "documents" &&
      (row.metadata as Record<string, unknown>)?.deckTypeVersion === 1
    ) {
      const metadata = { ...(row.metadata as Record<string, unknown>) };
      const fields = ["deck", "opponent", "deckSnapshot", "opponentSnapshot"];
      if (
        old &&
        fields.some((key) => key in ((old.metadata ?? {}) as object))
      ) {
        state.legacy_deck_links ??= [];
        if (!state.legacy_deck_links.some((a) => a.document_id === id))
          state.legacy_deck_links.push({
            id,
            document_id: id,
            owner: "demo",
            metadata: structuredClone(old.metadata),
            revision: old.revision,
          });
      }
      fields.forEach((key) => delete metadata[key]);
      row = { ...row, metadata };
    }
    const next = {
      ...old,
      ...row,
      id,
      owner: "demo",
      author: "demo",
      revision: Number(old?.revision ?? 0) + 1,
    };
    state[table] = [...rows.filter((r) => r.id !== id), next];
    persist(state);
    return next as Row;
  }
  if (table === "documents" && row.id && row.revision !== undefined) {
    const { data, error } = await db.rpc("edit_document", {
      target: row.id,
      expected_revision: row.revision,
      payload: row,
    });
    if (error) throw error;
    return data as Row;
  }
  const request = row.id
    ? db
        .from(table)
        .update(
          Object.fromEntries(
            Object.entries(row).filter(([key]) => key !== "id"),
          ),
        )
        .eq("id", row.id)
    : db.from(table).insert(row);
  const { data, error } = await request.select().single();
  if (error) throw error;
  return data as Row;
}
export async function remove(table: string, id: string) {
  if (!db) {
    const state = local();
    state[table] = (state[table] ?? []).filter((r) => r.id !== id);
    persist(state);
    return;
  }
  const { error } = await db.from(table).delete().eq("id", id);
  if (error) throw error;
}
export async function rpc(
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  if (db) {
    const { data, error } = await db.rpc(name, args);
    if (error) throw error;
    return data;
  }
  if (name === "admin_members")
    return (await list("profiles")).map((p) => ({
      ...p,
      status: p.status ?? "active",
      provider: "demo",
    }));
  if (name === "admin_invites")
    return (await list("member_invites")).map((row) =>
      Object.fromEntries(
        Object.entries(row).filter(([key]) => key !== "token"),
      ),
    );
  if (name === "demo_add_pending_member") {
    await save("profiles", {
      display_name: "デモ承認待ち",
      role: "guest",
      status: "pending",
    });
    return;
  }
  if (name === "admin_manage_member") {
    const state = local();
    const target = state.profiles.find((p) => p.id === args.target);
    if (!target) throw Error("メンバーが見つかりません");
    if (args.target === "demo") throw Error("自分自身の状態は変更できません");
    if (args.action === "approve") {
      target.status = "active";
      target.role = args.value;
    } else if (args.action === "role") target.role = args.value;
    else if (args.action === "suspend") target.status = "suspended";
    else if (args.action === "reactivate") target.status = "active";
    persist(state);
    return;
  }
  if (name === "create_member_invite") {
    const token = "demo-" + localId().replaceAll("-", "");
    const row = await save("member_invites", {
      token,
      role: args.invite_role,
      target_user: args.target,
      created_at: new Date().toISOString(),
      expires_at: new Date(
        Date.now() + Number(args.hours) * 3600000,
      ).toISOString(),
      used_by: null,
      revoked_at: null,
    });
    return { token, id: row.id, expires_at: row.expires_at };
  }
  if (name === "revoke_member_invite") {
    await save("member_invites", {
      id: args.target,
      revoked_at: new Date().toISOString(),
    });
    return;
  }
  if (name === "edit_deck_type") {
    const payload = args.payload as Record<string, unknown>;
    if (payload.representative_pokemon !== undefined)
      validatePokemonChoices(payload.representative_pokemon);
    const state = local();
    state.deck_types = state.deck_types.map((t) =>
      t.id === args.target ? { ...t, ...(args.payload as object) } : t,
    );
    persist(state);
  } else if (name === "choose_environment") {
    if (
      !(await list("environments")).some(
        (e) => e.id === args.target && e.format === "スタンダード",
      )
    )
      throw Error("現行にはスタンダード環境を選択してください");
    await save("settings", { id: "true", environment_id: args.target });
  } else if (name === "add_environment") {
    await save("environments", args.payload as Record<string, unknown>);
  } else if (name === "remove_participant") {
    const state = local();
    state.participants = (state.participants ?? []).filter(
      (r) => !(r.practice_id === args.target && r.user_id === args.member),
    );
    persist(state);
  } else if (name === "create_practice") {
    const p = await save("practices", args.payload as Record<string, unknown>);
    await save("participants", { practice_id: p.id, user_id: "demo" });
    return p.id;
  } else throw Error("デモではこの管理操作を実行しません");
}
type CopyFile = { bucket: string; src: string; dest: string };
type CopyJob = { id: string; files: CopyFile[] };
export async function abortSnapshot(job: CopyJob) {
  if (!db) return;
  if (job.files.length) {
    const { error } = await db.storage
      .from("study-images")
      .remove(job.files.map((f) => f.dest));
    if (error) throw error;
  }
  await rpc("cancel_snapshot", { target: job.id });
}
export async function shareSnapshot(
  source: Row,
  target: string | null,
): Promise<string> {
  if (!db) {
    const decks = await list("decks");
    const metadata = structuredClone(source.metadata) as Record<
      string,
      unknown
    >;
    for (const key of metadata.deckTypeVersion === 1
      ? []
      : ["deck", "opponent"]) {
      const d = decks.find((d) => d.id === metadata[key]);
      if (d) metadata[key + "Snapshot"] = structuredClone(d);
    }
    if (metadata.unifiedBodyVersion === 1)
      for (const key of [
        "advantage",
        "unpleasant",
        "response",
        "deepDive",
        "summary",
        "analysis",
        "scenes",
      ])
        delete metadata[key];
    const copy = await save("documents", {
      ...structuredClone(source),
      id: undefined,
      revision: undefined,
      metadata,
      scope: target ? "practice" : "private",
      practice_id: target,
      snapshot: Boolean(target),
      published: true,
    });
    return copy.id;
  }
  const job = (await rpc("begin_snapshot", {
    source: source.id,
    target,
    expected_revision: source.revision,
  })) as CopyJob;
  try {
    for (const f of job.files) {
      const { error } = await db.storage
        .from(f.bucket)
        .copy(f.src, f.dest, { destinationBucket: "study-images" });
      if (error) throw error;
    }
    await rpc("finish_snapshot", { target: job.id });
    return job.id;
  } catch (error) {
    try {
      await abortSnapshot(job);
    } catch {
      throw Error(
        "共有は公開されていません。準備画像の回収に失敗しました。「未完了の共有」から回収してください",
      );
    }
    throw error;
  }
}
export async function imageURL(path: string) {
  if (!db) return path;
  const { data, error } = await db.storage
    .from("study-images")
    .createSignedUrl(path, 120);
  if (error) throw error;
  return data.signedUrl;
}

// Capture selected construction contents in the study's own permission boundary.
export async function saveStudy(
  input: Record<string, unknown>,
  previous?: Row,
  refreshDecks = false,
) {
  const metadata = structuredClone(input.metadata) as Record<string, unknown>;
  const before = (previous?.metadata ?? {}) as Record<string, unknown>;
  let base = previous;
  if (!base?.id) base = await save("documents", { ...input, scope: "private" });
  const copied: string[] = [];
  try {
    for (const key of metadata.deckTypeVersion === 1
      ? []
      : ["deck", "opponent"]) {
      const id = String(metadata[key] ?? "");
      if (!id) continue;
      if (!refreshDecks && before[key] === id && before[key + "Snapshot"]) {
        metadata[key + "Snapshot"] = before[key + "Snapshot"];
        continue;
      }
      const deck = (await list("decks")).find((d) => d.id === id);
      if (!deck)
        throw Error("選択した構築を取得できません。構築を選び直してください");
      const frozen = structuredClone(deck);
      delete frozen.owner;
      if (frozen.image_path && db) {
        const dest = `${base.id}/${localId()}`;
        const { error } = await db.storage
          .from("deck-images")
          .copy(String(frozen.image_path), dest, {
            destinationBucket: "study-images",
          });
        if (error) throw error;
        copied.push(dest);
        frozen.image_path = dest;
      }
      metadata[key + "Snapshot"] = frozen;
    }
    return await save("documents", {
      ...input,
      id: base.id,
      revision: base.revision,
      metadata,
    });
  } catch (error) {
    if (db && copied.length)
      await db.storage.from("study-images").remove(copied);
    throw error;
  }
}

export async function saveDeck(input: Record<string, unknown>, previous?: Row) {
  const row = await save("decks", input);
  if (previous && !previous.id && previous.image_path) {
    let image = String(previous.image_path);
    if (db) {
      const dest = `${row.id}/${localId()}`;
      const { error } = await db.storage.from("deck-images").copy(image, dest);
      if (error) throw error;
      image = dest;
    }
    return save("decks", { id: row.id, image_path: image });
  }
  return row;
}
