import { demoCollection } from "./metagame/demoCollection";
import { demoMetagame, fictionalMetagame } from "./metagame/demoMetagame";
import { reviewDemoSeed } from "./reviewDemoSeed";
import {
  notificationPageSize,
  type StudyNotificationReader,
} from "../application/notifications/study-notifications";
import type { Repository } from "../application/ports";
import type { StoredRecord } from "../application/records/stored-record";
import { pokemonChoices } from "../application/pokemonRecords";
import { validatePokemonChoices } from "../domain/decks/representative-pokemon";
import { typeSeeds } from "./demoSeeds";
export function createDemoRepository(
  demo: boolean,
  configurationError: string,
  reviewDemo = false,
): Repository & StudyNotificationReader {
  const localId = () =>
    globalThis.crypto?.randomUUID?.() ??
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const n = Math.floor(Math.random() * 16);
      return (c === "x" ? n : (n & 3) | 8).toString(16);
    });
  const extra: StoredRecord = {
    id: "00000000-0000-0000-0000-000000000002",
    name: "エクストラ",
    format: "エクストラ",
    marks: [],
    latest_mark: null,
    starts: "2026-12-17",
  };
  const initial: Record<string, StoredRecord[]> = {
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
    ...(reviewDemo
      ? {
          ...reviewDemoSeed(),
          metagame_events: fictionalMetagame(),
          metagame_imports: [
            {
              id: "fictional-import",
              status: "success",
              created_at: new Date().toISOString(),
            },
          ],
        }
      : {}),
  };
  // Visual review fixtures are accepted only by the offline fictional build.
  if (reviewDemo && typeof window !== "undefined") {
    const raw = new URLSearchParams(window.location.search).get("bellCount");
    const count = raw === null ? -1 : Number(raw);
    if ([0, 1, 5, 9, 10, 50, 99, 100, 1000].includes(count)) {
      const state = structuredClone(initial);
      const sample = state.study_notifications[0];
      state.comments = Array.from({ length: count }, (_, i) => ({
        id: `bell-fixture-comment-${i}`,
        thread_id: sample.thread_id,
        author: "review-demo-peer",
        body: `【架空】未読件数確認用コメント${i + 1}`,
      }));
      state.study_notifications = state.comments.map((comment, i) => ({
        ...sample,
        id: `bf000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        comment_id: comment.id,
      }));
      persist(state);
    }
  }
  function local(): Record<string, StoredRecord[]> {
    if (!demo)
      throw Error(
        configurationError ||
          "実データ接続を確認してください。デモへは切り替えません。",
      );
    const state = JSON.parse(
      localStorage.getItem("pokeca-demo-v1") || JSON.stringify(initial),
    ) as Record<string, StoredRecord[]>;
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
    for (const d of state.documents ?? []) {
      if (d.content_version === undefined) {
        d.content_version = 1;
        updated = true;
      }
    }
    if (updated) persist(state);
    return state;
  }
  function persist(state: Record<string, StoredRecord[]>) {
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  }
  function notifyComment(
    state: Record<string, StoredRecord[]>,
    comment: StoredRecord,
  ) {
    const thread = (state.threads ?? []).find(
      (t) => t.id === comment.thread_id,
    );
    if (!thread) return;
    const owner = (state.documents ?? []).find(
      (d) => d.id === thread.document_id,
    )?.owner;
    const recipients = new Set([
      owner,
      thread.author,
      ...(state.comments ?? [])
        .filter((c) => c.thread_id === thread.id && c.id !== comment.id)
        .map((c) => c.author),
    ]);
    for (const recipient of recipients) {
      if (
        !recipient ||
        recipient === comment.author ||
        !(state.profiles ?? []).some(
          (p) => p.id === recipient && p.status === "active",
        )
      )
        continue;
      const events = (state.study_notifications ??= []);
      if (
        events.some(
          (n) => n.recipient === recipient && n.comment_id === comment.id,
        )
      )
        continue;
      events.push({
        id: localId(),
        recipient,
        document_id: thread.document_id,
        thread_id: thread.id,
        comment_id: comment.id,
        kind: recipient === owner ? "comment" : "reply",
        created_at: new Date().toISOString(),
        read_at: null,
      });
    }
  }
  async function list(table: string): Promise<StoredRecord[]> {
    const records = local()[table] ?? [];
    return table === "documents"
      ? records.filter(
          (d) => d.publication_state !== "draft" || d.owner === "demo",
        )
      : records;
  }
  const unreadNotificationCount: StudyNotificationReader["unreadNotificationCount"] =
    async (userId) => {
      const state = local();
      if (
        userId !== "demo" ||
        !(state.profiles ?? []).some(
          (p) => p.id === "demo" && p.status === "active",
        )
      )
        return 0;
      return Math.min(
        100,
        (state.study_notifications ?? []).filter(
          (n) => n.recipient === userId && !n.read_at,
        ).length,
      );
    };
  const studyNotifications: StudyNotificationReader["studyNotifications"] =
    async ({ userId, onlyUnread, before }) => {
      const state = local();
      const rows = (state.study_notifications ?? [])
        .filter((n) => n.recipient === userId && (!onlyUnread || !n.read_at))
        .filter(
          (n) =>
            !before ||
            String(n.created_at) < before.createdAt ||
            (n.created_at === before.createdAt && n.id < before.id),
        )
        .sort(
          (a, b) =>
            String(b.created_at).localeCompare(String(a.created_at)) ||
            b.id.localeCompare(a.id),
        );
      const page = rows.slice(0, notificationPageSize),
        last = page.at(-1);
      return {
        items: page.map((n) => {
          const d = (state.documents ?? []).find((d) => d.id === n.document_id),
            t = (state.threads ?? []).find((t) => t.id === n.thread_id);
          const practice = (state.practices ?? []).find(
            (p) => p.id === t?.practice_id,
          );
          return {
            id: n.id,
            documentId: String(n.document_id),
            threadId: String(n.thread_id),
            commentId: String(n.comment_id),
            documentTitle: String(d?.title ?? "座学"),
            practiceTitle: t?.practice_id
              ? String(practice?.title ?? "練習回")
              : undefined,
            kind:
              n.kind === "reply" ? ("reply" as const) : ("comment" as const),
            createdAt: String(n.created_at),
            readAt: n.read_at ? String(n.read_at) : null,
          };
        }),
        next:
          rows.length > notificationPageSize && last
            ? { createdAt: String(last.created_at), id: last.id }
            : undefined,
      };
    };
  const notificationConversation: StudyNotificationReader["notificationConversation"] =
    async (target) => {
      const state = local();
      const document = (state.documents ?? []).find(
          (d) => d.id === target.documentId && d.published !== false,
        ),
        thread = (state.threads ?? []).find(
          (t) =>
            t.id === target.threadId && t.document_id === target.documentId,
        );
      if (!document || !thread) return { status: "unavailable", document };
      const comments = (state.comments ?? []).filter(
        (c) => c.thread_id === target.threadId,
      );
      return {
        status: "available",
        document,
        thread,
        comment: comments.find((c) => c.id === target.commentId),
        reply: comments.find((c) => c.id === target.replyId),
      };
    };
  const threadComments: StudyNotificationReader["threadComments"] = async ({
    threadId,
    before,
  }) => {
    const rows = (local().comments ?? [])
      .filter((c) => c.thread_id === threadId && (!before || c.id < before))
      .sort((a, b) => b.id.localeCompare(a.id));
    const items = rows.slice(0, notificationPageSize);
    return {
      items,
      next: rows.length > notificationPageSize ? items.at(-1)?.id : undefined,
    };
  };
  async function save(table: string, row: Record<string, unknown>) {
    if (table === "deck_types" && row.representative_pokemon !== undefined)
      validatePokemonChoices(row.representative_pokemon);
    const state = local();
    if (table === "deck_types") {
      if (!("environment_id" in row) && !row.id)
        row = { ...row, environment_id: state.settings[0]?.environment_id };
      if (
        "environment_id" in row &&
        !state.environments.some((e) => e.id === row.environment_id)
      )
        throw Error("レギュレーションを選択してください");
    }
    const rows = state[table] ?? [];
    if (table === "participants") {
      const existing = rows.find(
        (p) => p.practice_id === row.practice_id && p.user_id === row.user_id,
      );
      if (existing) return existing;
    }
    const id = String(row.id ?? localId());
    const old = rows.find((r) => r.id === id);
    if (table === "documents" && old && row.id && row.revision === undefined)
      return old;
    let publicationPractice: string | undefined;
    if (table === "documents") {
      const profile = state.profiles.find((p) => p.id === "demo");
      if (profile?.status !== "active" || (old && old.owner !== "demo"))
        throw Error("forbidden");
      const wasPublished = Boolean(old && old.publication_state !== "draft");
      const intent = String(
        row.publication_intent ?? (wasPublished ? "update" : "draft"),
      );
      if (intent === "draft" && wasPublished)
        throw Error("公開した座学は下書きに戻せません");
      if (old && row.request_id && old.last_save_request === row.request_id)
        return old;
      if (intent === "publish" && wasPublished)
        throw Error("公開済みの座学は変更を保存してください");
      let scope = String(row.scope ?? old?.scope ?? "private");
      if (intent === "draft") scope = "private";
      else if (intent === "publish") {
        if (["core", "admin"].includes(String(profile.role))) scope = "core";
        else {
          const round = String(row.publication_practice ?? "");
          if (
            !state.participants.some(
              (p) => p.practice_id === round && p.user_id === "demo",
            )
          )
            throw Error("参加中の練習会を選んでください");
          scope = "private";
          publicationPractice = round;
        }
      } else if (intent !== "update" || !wasPublished)
        throw Error("下書き保存または公開を選んでください");
      row = {
        ...row,
        scope,
        publication_state: intent === "draft" ? "draft" : "published",
        published:
          old && row.revision !== undefined ? true : (row.published ?? true),
        last_save_request: row.request_id ?? null,
      };
      delete row.publication_intent;
      delete row.publication_practice;
      delete row.request_id;
    }
    if (
      table === "documents" &&
      old &&
      [
        "title",
        "kind",
        "scope",
        "publication_state",
        "environment_id",
        "body",
        "plain",
        "metadata",
      ].every((key) => JSON.stringify(old[key]) === JSON.stringify(row[key]))
    )
      return old;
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
    const reviewContent = (r: Record<string, unknown>) => {
      const metadata = { ...((r.metadata ?? {}) as Record<string, unknown>) };
      delete metadata.tags;
      delete metadata.status;
      return JSON.stringify([
        r.body,
        r.plain,
        metadata,
        r.kind,
        r.environment_id,
      ]);
    };
    const next = {
      ...old,
      ...row,
      id,
      owner: "demo",
      author: "demo",
      ...(table === "documents"
        ? {
            content_version: old
              ? Number(old.content_version ?? 1) +
                (reviewContent(old) === reviewContent(row) ? 0 : 1)
              : 1,
          }
        : {}),
      revision: Number(old?.revision ?? 0) + 1,
    };
    state[table] = [...rows.filter((r) => r.id !== id), next];
    if (publicationPractice) {
      state.practice_studies ??= [];
      if (
        !state.practice_studies.some(
          (g) => g.document_id === id && g.practice_id === publicationPractice,
        )
      )
        state.practice_studies.push({
          id: localId(),
          document_id: id,
          practice_id: publicationPractice,
          shared_by: "demo",
        });
    }
    if (table === "comments" && !old) notifyComment(state, next);
    persist(state);
    return next as StoredRecord;
  }
  async function remove(table: string, id: string) {
    const state = local();
    state[table] = (state[table] ?? []).filter((r) => r.id !== id);
    persist(state);
    return;
  }
  async function rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    if (
      [
        "metagame_snapshot",
        "import_metagame",
        "my_metagame_practice_targets",
        "add_metagame_practice_target",
        "remove_metagame_practice_target",
      ].includes(name)
    ) {
      const state = local();
      const result = demoMetagame(name, args, state, localId);
      persist(state);
      return result;
    }
    if (name.startsWith("demo_collection_")) {
      const state = local();
      const result = demoCollection(
        name.slice("demo_collection_".length),
        args,
        state,
        localId,
      );
      persist(state);
      return result;
    }
    if (name === "reset_review_demo" && reviewDemo) {
      persist({
        ...initial,
        ...reviewDemoSeed(),
        metagame_events: fictionalMetagame(),
      });
      return;
    }
    if (
      [
        "create_practice_join_link",
        "create_practice_invitation_link",
        "practice_invitation_preview",
        "list_practice_join_links",
        "revoke_practice_join_link",
        "practice_join_link_info",
        "join_practice_link",
        "save_practice_plan",
      ].includes(name)
    ) {
      const state = local();
      if (
        name !== "practice_invitation_preview" &&
        !(state.profiles ?? []).some(
          (p) => p.id === "demo" && p.status === "active",
        )
      )
        throw Error("承認済みの会員でログインしてください");
      const hash = async (token: string) =>
        Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(token),
            ),
          ),
        )
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      const links = (state.practice_join_links ??= []);
      if (
        [
          "practice_invitation_preview",
          "practice_join_link_info",
          "join_practice_link",
        ].includes(name)
      ) {
        const token = String(args.token ?? "");
        if (!/^[0-9a-f]{64}$/.test(token))
          throw Error("練習リンクが無効・期限切れ・失効済みです");
        const digest = await hash(token);
        const link = links.find((l) => l.token_hash === digest);
        const p = (state.practices ?? []).find(
          (p) => p.id === link?.practice_id,
        );
        if (
          !link ||
          !p ||
          link.revoked_at ||
          Date.parse(String(link.expires_at)) <= Date.now() ||
          Date.parse(String(p.starts)) <= Date.now()
        )
          throw Error("練習リンクが無効・期限切れ・失効済みです");
        if (name === "practice_invitation_preview")
          return {
            title: link.public_name || "練習会への招待",
            starts: p.starts,
            ends: p.ends,
            location: p.location,
            time_zone: "Asia/Tokyo",
          };
        if (name === "practice_join_link_info")
          return {
            id: p.id,
            title: link.public_name || "練習会への招待",
            starts: p.starts,
            environment_id: p.environment_id,
            expires_at: link.expires_at,
          };
        const participants = (state.participants ??= []);
        if (
          !participants.some(
            (r) => r.practice_id === p.id && r.user_id === "demo",
          )
        )
          participants.push({
            id: localId(),
            practice_id: p.id,
            user_id: "demo",
          });
        persist(state);
        return p.id;
      }
      if (name === "revoke_practice_join_link") {
        const link = links.find((l) => l.id === args.target);
        if (
          !link ||
          !(state.practices ?? []).some(
            (p) => p.id === link.practice_id && p.owner === "demo",
          )
        )
          throw Error("forbidden");
        link.revoked_at ??= new Date().toISOString();
        persist(state);
        return;
      }
      const p = (state.practices ?? []).find((p) => p.id === args.target);
      if (!p) throw Error("forbidden");
      if (name === "save_practice_plan") {
        if (
          !(state.participants ?? []).some(
            (r) => r.practice_id === p.id && r.user_id === "demo",
          )
        )
          throw Error("forbidden");
        if (
          !["draft", "submitted", "cancelled"].includes(
            String(args.next_status),
          )
        )
          throw Error("予定の状態を確認してください");
        if (
          args.next_status !== "cancelled" &&
          Date.parse(String(p.starts)) <= Date.now()
        )
          throw Error("予定の提出・変更期限は練習開始までです");
        if (
          args.next_status === "submitted" &&
          (!args.used_type || !args.opponent_type)
        )
          throw Error("使用デッキと対面デッキを選択してください");
        if (
          [args.used_type, args.opponent_type].some(
            (id) =>
              id &&
              !(state.deck_types ?? []).some(
                (d) => d.id === id && d.environment_id === p.environment_id,
              ),
          )
        )
          throw Error("この回の環境に合うデッキ種類を選択してください");
        const plans = (state.practice_plans ??= []);
        const previous = plans.find(
          (r) => r.practice_id === p.id && r.user_id === "demo",
        );
        if (
          previous &&
          previous.used_type_id === (args.used_type ?? null) &&
          previous.opponent_type_id === (args.opponent_type ?? null) &&
          previous.status === args.next_status
        )
          return previous.id;
        if (Number(previous?.revision ?? 0) !== args.expected_revision)
          throw Error("予定が更新されています。再読込して確認してください");
        const next = {
          id: previous?.id ?? localId(),
          practice_id: p.id,
          user_id: "demo",
          used_type_id: args.used_type ?? null,
          opponent_type_id: args.opponent_type ?? null,
          status: args.next_status,
          revision: Number(previous?.revision ?? 0) + 1,
        };
        state.practice_plans = [...plans.filter((r) => r.id !== next.id), next];
        persist(state);
        return next.id;
      }
      if (p.owner !== "demo") throw Error("forbidden");
      if (name === "list_practice_join_links")
        return links
          .filter((l) => l.practice_id === p.id)
          .map(({ id, expires_at, revoked_at }) => ({
            id,
            expires_at,
            revoked_at,
          }));
      const publicName = String(args.invitation_name ?? "").trim();
      if (
        name === "create_practice_invitation_link" &&
        (!publicName || publicName.length > 120)
      )
        throw Error("公開用の案内名を120文字以内で入力してください");
      const hours = Number(args.hours);
      if (
        !Number.isInteger(hours) ||
        hours < 1 ||
        hours > 168 ||
        Date.parse(String(p.starts)) <= Date.now()
      )
        throw Error("開始前の練習と1〜168時間の期限を指定してください");
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const expires_at = new Date(
        Math.min(Date.now() + hours * 3600000, Date.parse(String(p.starts))),
      ).toISOString();
      const link = {
        id: localId(),
        practice_id: p.id,
        public_name: publicName || null,
        token_hash: await hash(token),
        created_by: "demo",
        expires_at,
        revoked_at: null,
      };
      links.push(link);
      persist(state);
      return { id: link.id, token, expires_at };
    }
    if (name === "set_study_notification_read") {
      const state = local();
      const n = (state.study_notifications ?? []).find(
        (n) => n.id === args.target && n.recipient === "demo",
      );
      if (!n) throw Error("forbidden");
      n.read_at = args.seen ? (n.read_at ?? new Date().toISOString()) : null;
      persist(state);
      return;
    }
    const markReview = (
      state: Record<string, StoredRecord[]>,
      d: StoredRecord,
      practice: unknown,
      method: string,
    ) => {
      state.study_review_states ??= [];
      state.study_review_states = state.study_review_states.filter(
        (r) =>
          !(
            r.document_id === d.id &&
            r.user_id === "demo" &&
            (r.practice_id ?? null) === (practice ?? null)
          ),
      );
      state.study_review_states.push({
        id: localId(),
        document_id: d.id,
        user_id: "demo",
        practice_id: practice ?? null,
        content_version: d.content_version,
        method,
      });
    };
    if (
      [
        "set_study_review",
        "post_versioned_study_review",
        "post_versioned_study_reply",
      ].includes(name)
    ) {
      const state = local();
      const thread = (state.threads ?? []).find(
        (t) => t.id === args.target_thread,
      );
      const d = (state.documents ?? []).find(
        (d) => d.id === (thread?.document_id ?? args.target),
      );
      const practice = thread ? thread.practice_id : args.practice;
      const attends = (id: unknown) =>
        (state.participants ?? []).some(
          (p) => p.practice_id === id && p.user_id === "demo",
        );
      const base =
        d &&
        ((d.owner === "demo" && d.scope !== "practice") ||
          d.scope === "core" ||
          (d.scope === "practice" && attends(d.practice_id)));
      const grant =
        d &&
        (state.practice_studies ?? []).some(
          (g) =>
            g.document_id === d.id &&
            g.practice_id === practice &&
            attends(practice),
        );
      if (
        !d ||
        (practice ? !grant : !base) ||
        (name === "set_study_review" && d.owner === "demo")
      )
        throw Error("forbidden");
      if (
        !(name === "set_study_review" && args.reviewed === false) &&
        d.content_version !== args.expected_version
      )
        throw Error("本文が更新されています。再読込して確認してください");
      if (name === "set_study_review") {
        if (args.reviewed) markReview(state, d, practice, "lgtm");
        else
          state.study_review_states = (state.study_review_states ?? []).filter(
            (r) =>
              !(
                r.document_id === d.id &&
                r.user_id === "demo" &&
                (r.practice_id ?? null) === (practice ?? null)
              ),
          );
      } else {
        if (!String(args.comment_body ?? "").trim())
          throw Error("コメントを入力してください");
        const existing = (state.comments ?? []).find(
          (c) => c.id === args.request_id,
        );
        if (
          existing &&
          (existing.author !== "demo" ||
            existing.body !== args.comment_body ||
            existing.thread_id !== (thread?.id ?? args.request_id))
        )
          throw Error("conflicting review request");
        if (!existing) {
          if (!thread)
            (state.threads ??= []).push({
              id: String(args.request_id),
              document_id: d.id,
              practice_id: practice ?? null,
              anchor: args.quote_anchor,
              author: "demo",
              resolved: false,
            });
          (state.comments ??= []).push({
            id: String(args.request_id),
            thread_id: thread?.id ?? args.request_id,
            body: args.comment_body,
            author: "demo",
          });
          notifyComment(state, state.comments[state.comments.length - 1]);
        }
      }
      persist(state);
      return args.request_id;
    }
    if (name === "post_study_review") {
      const state = local();
      if (!String(args.comment_body ?? "").trim())
        throw Error("コメントを入力してください");
      const existing = (state.comments ?? []).find(
        (c) => c.id === args.request_id,
      );
      if (existing) {
        if (existing.body !== args.comment_body)
          throw Error("conflicting review request");
        return existing.id;
      }
      state.threads = [
        ...(state.threads ?? []),
        {
          id: String(args.request_id),
          document_id: args.target,
          practice_id: args.practice,
          anchor: args.quote_anchor,
          author: "demo",
          resolved: false,
        },
      ];
      state.comments = [
        ...(state.comments ?? []),
        {
          id: String(args.request_id),
          thread_id: args.request_id,
          body: args.comment_body,
          author: "demo",
        },
      ];
      notifyComment(state, state.comments[state.comments.length - 1]);
      persist(state);
      return args.request_id;
    }
    if (name === "share_study_reference") {
      const state = local();
      const d = (state.documents ?? []).find(
        (d) =>
          d.id === args.source &&
          d.owner === "demo" &&
          !d.snapshot &&
          d.publication_state !== "draft",
      );
      if (
        !d ||
        !(state.participants ?? []).some(
          (p) => p.practice_id === args.target && p.user_id === "demo",
        )
      )
        throw Error("forbidden");
      state.practice_studies ??= [];
      if (
        !state.practice_studies.some(
          (r) => r.practice_id === args.target && r.document_id === d.id,
        )
      )
        state.practice_studies.push({
          id: localId(),
          practice_id: args.target,
          document_id: d.id,
        });
      persist(state);
      return d.id;
    }
    if (name === "unshare_study_reference") {
      const state = local();
      state.practice_studies = (state.practice_studies ?? []).filter(
        (r) =>
          !(r.document_id === args.source && r.practice_id === args.target),
      );
      persist(state);
      return;
    }
    if (name === "delete_study") {
      const state = local();
      const d = (state.documents ?? []).find(
        (d) => d.id === args.target && d.owner === "demo",
      );
      if (!d || d.revision !== args.expected_revision)
        throw Error("資料が更新されています");
      state.documents = state.documents.filter((r) => r.id !== d.id);
      state.practice_studies = (state.practice_studies ?? []).filter(
        (r) => r.document_id !== d.id,
      );
      state.study_deletions = [...(state.study_deletions ?? []), { id: d.id }];
      const removed = new Set(
        (state.threads ?? [])
          .filter((r) => r.document_id === d.id)
          .map((r) => r.id),
      );
      state.threads = (state.threads ?? []).filter((r) => !removed.has(r.id));
      state.comments = (state.comments ?? []).filter(
        (r) => !removed.has(String(r.thread_id)),
      );
      persist(state);
      return;
    }
    if (name === "finish_study_deletion") {
      await remove("study_deletions", String(args.target));
      return;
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
      if (
        "environment_id" in payload &&
        !state.environments.some((e) => e.id === payload.environment_id)
      )
        throw Error("レギュレーションを選択してください");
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
      state.practice_plans = (state.practice_plans ?? []).filter(
        (r) => !(r.practice_id === args.target && r.user_id === args.member),
      );
      persist(state);
    } else if (name === "create_practice") {
      const p = await save(
        "practices",
        args.payload as Record<string, unknown>,
      );
      await save("participants", { practice_id: p.id, user_id: "demo" });
      return p.id;
    } else throw Error("デモではこの管理操作を実行しません");
  }

  return {
    list,
    save,
    remove,
    rpc,
    localId,
    studyNotifications,
    unreadNotificationCount,
    notificationConversation,
    threadComments,
  };
}
