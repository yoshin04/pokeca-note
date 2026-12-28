import {
  notificationPageSize,
  type StudyNotificationReader,
  type StudyNotification,
  type NotificationCursor,
} from "../application/notifications/study-notifications";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Repository } from "../application/ports";
import type { StoredRecord } from "../application/records/stored-record";
import { validatePokemonChoices } from "../domain/decks/representative-pokemon";
export function createSupabaseRepository(
  db: SupabaseClient,
): Repository & StudyNotificationReader {
  const localId = () => globalThis.crypto.randomUUID();
  let publicationReady = false;
  async function requirePublicationSchema() {
    if (publicationReady) return;
    const { error } = await db
      .from("documents")
      .select("publication_state")
      .limit(0);
    if (error) {
      if (["42703", "PGRST204"].includes(error.code))
        throw Error(
          "下書き機能のDB準備が完了していません。入力は保持されています。操作確認用デモを利用するか、準備完了後に再試行してください。",
        );
      throw error;
    }
    publicationReady = true;
  }

  async function list(table: string): Promise<StoredRecord[]> {
    const { data, error } = await db.from(table).select("*");
    if (error) throw error;
    return data as StoredRecord[];
  }
  const unreadNotificationCount: StudyNotificationReader["unreadNotificationCount"] =
    async (userId) => {
      const { data, error } = await db
        .from("study_notifications")
        .select("id")
        .eq("recipient", userId)
        .is("read_at", null)
        .limit(100);
      if (error) throw error;
      if (!Array.isArray(data)) throw Error("未読件数を取得できませんでした");
      return data.length;
    };
  const studyNotifications: StudyNotificationReader["studyNotifications"] =
    async ({ userId, onlyUnread, before }) => {
      let query = db
        .from("study_notifications")
        .select(
          "id,document_id,thread_id,comment_id,kind,created_at,read_at,document:documents(id,title),thread:threads(practice_id,practice:practices(title))",
        )
        .eq("recipient", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (onlyUnread) query = query.is("read_at", null);
      if (before) {
        // Keep PostgreSQL microseconds intact. Restrict cursor syntax before using PostgREST's OR grammar.
        if (
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
            before.createdAt,
          ) ||
          !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(before.id)
        )
          throw Error("お知らせの読込位置が無効です。更新してください。");
        query = query.or(
          `created_at.lt.${before.createdAt},and(created_at.eq.${before.createdAt},id.lt.${before.id})`,
        );
      }
      const { data, error } = await query.limit(notificationPageSize + 1);
      if (error) throw error;
      type Row = {
        id: string;
        document_id: string;
        thread_id: string;
        comment_id: string;
        kind: "comment" | "reply";
        created_at: string;
        read_at: string | null;
        document: { id: string; title: string } | null;
        thread: {
          practice_id: string | null;
          practice: { title: string } | null;
        } | null;
      };
      const raw = (data ?? []) as unknown as Row[];
      const page = raw.slice(0, notificationPageSize),
        last = page.at(-1);
      const items: StudyNotification[] = page.map((n) => ({
        id: n.id,
        documentId: n.document_id,
        threadId: n.thread_id,
        commentId: n.comment_id,
        documentTitle: n.document?.title ?? "座学",
        practiceTitle: n.thread?.practice_id
          ? (n.thread.practice?.title ?? "練習回")
          : undefined,
        kind: n.kind,
        createdAt: n.created_at,
        readAt: n.read_at,
      }));
      return {
        items,
        next:
          raw.length > notificationPageSize && last
            ? ({
                createdAt: last.created_at,
                id: last.id,
              } satisfies NotificationCursor)
            : undefined,
      };
    };
  const notificationConversation: StudyNotificationReader["notificationConversation"] =
    async (target) => {
      const [document, thread] = await Promise.all([
        db
          .from("documents")
          .select("*")
          .eq("id", target.documentId)
          .maybeSingle(),
        db
          .from("threads")
          .select("*")
          .eq("id", target.threadId)
          .eq("document_id", target.documentId)
          .maybeSingle(),
      ]);
      if (document.error) throw document.error;
      if (thread.error) throw thread.error;
      if (!document.data || !thread.data)
        return {
          status: "unavailable",
          document: document.data ? (document.data as StoredRecord) : undefined,
        };
      const { data, error } = await db
        .from("comments")
        .select("*")
        .eq("thread_id", target.threadId)
        .in("id", [
          target.commentId,
          ...(target.replyId ? [target.replyId] : []),
        ]);
      if (error) throw error;
      const comments = (data ?? []) as StoredRecord[];
      return {
        status: "available",
        document: document.data as StoredRecord,
        thread: thread.data as StoredRecord,
        comment: comments.find((c) => c.id === target.commentId),
        reply: comments.find((c) => c.id === target.replyId),
      };
    };
  const threadComments: StudyNotificationReader["threadComments"] = async ({
    threadId,
    before,
  }) => {
    let query = db
      .from("comments")
      .select("*")
      .eq("thread_id", threadId)
      .order("id", { ascending: false });
    if (before) {
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(before))
        throw Error("会話の読込位置が無効です。更新してください。");
      query = query.lt("id", before);
    }
    const { data, error } = await query.limit(notificationPageSize + 1);
    if (error) throw error;
    const raw = (data ?? []) as StoredRecord[],
      items = raw.slice(0, notificationPageSize);
    return {
      items,
      next: raw.length > notificationPageSize ? items.at(-1)?.id : undefined,
    };
  };
  async function save(table: string, row: Record<string, unknown>) {
    if (table === "documents") await requirePublicationSchema();
    if (table === "deck_types" && row.representative_pokemon !== undefined)
      validatePokemonChoices(row.representative_pokemon);
    if (table === "documents" && row.id && row.revision === undefined) {
      const { data, error } = await db.rpc("create_document_once", {
        target: row.id,
        payload: row,
      });
      if (error) throw error;
      return data as StoredRecord;
    }
    if (table === "documents" && row.id && row.revision !== undefined) {
      const { data, error } = await db.rpc("edit_document", {
        target: row.id,
        expected_revision: row.revision,
        payload: row,
      });
      if (error) throw error;
      return data as StoredRecord;
    }
    if (table === "participants") {
      // INSERT ... ON CONFLICT DO NOTHING: retain existing owner-only INSERT RLS.
      const { error } = await db.from(table).upsert(row, {
        onConflict: "practice_id,user_id",
        ignoreDuplicates: true,
      });
      if (error) throw error;
      return row as StoredRecord;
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
    return data as StoredRecord;
  }
  async function remove(table: string, id: string) {
    const { error } = await db.from(table).delete().eq("id", id);
    if (error) throw error;
  }
  async function rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const { data, error } = await db.rpc(name, args);
    if (error) throw error;
    return data;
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
