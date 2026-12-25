import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseRepository } from "../src/infrastructure/supabaseRepository";
import type { StudyNotification } from "../src/application/notifications/study-notifications";

test("real REST notification pages survive 1000 read rows, ties, new arrivals and read changes", async () => {
  const status = JSON.parse(
    process.env.POKECA_LOCAL_STATUS_FILE
      ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
      : execFileSync("npx", ["supabase", "status", "--output", "json"], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
  );
  expect(["127.0.0.1", "localhost"]).toContain(
    new URL(status.API_URL).hostname,
  );
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
  const ids: string[] = [];
  const documentId = randomUUID(),
    threadId = randomUUID();
  const checked = async <T>(
    request: PromiseLike<{ data: T; error: unknown }>,
  ) => {
    const result = await request;
    if (result.error) throw result.error;
    return result.data;
  };
  try {
    const password = randomUUID() + "Aa1!",
      email = `notice-${randomUUID()}@example.invalid`;
    for (const address of [email, `author-${randomUUID()}@example.invalid`]) {
      const result = await admin.auth.admin.createUser({
        email: address,
        password,
        email_confirm: true,
      });
      if (result.error) throw result.error;
      ids.push(result.data.user.id);
    }
    await checked(
      admin
        .from("profiles")
        .update({ status: "active", role: "guest" })
        .in("id", ids),
    );
    const member = createClient(status.API_URL, status.ANON_KEY, options);
    const login = await member.auth.signInWithPassword({ email, password });
    if (login.error) throw login.error;
    const repository = createSupabaseRepository(member);
    await checked(
      admin.from("documents").insert({
        id: documentId,
        owner: ids[0],
        title: "Pagination fixture",
        kind: "video",
        scope: "private",
        environment_id: "00000000-0000-0000-0000-000000000001",
        body: {},
        plain: "fixture",
      }),
    );
    await checked(
      admin
        .from("threads")
        .insert({ id: threadId, document_id: documentId, author: ids[1] }),
    );
    await checked(
      admin.from("comments").insert(
        Array.from({ length: 1000 }, () => ({
          id: randomUUID(),
          thread_id: threadId,
          author: ids[1],
          body: "read history",
        })),
      ),
    );
    await checked(
      admin
        .from("study_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("document_id", documentId),
    );
    const latestComment = randomUUID();
    await checked(
      admin.from("comments").insert({
        id: latestComment,
        thread_id: threadId,
        author: ids[1],
        body: "latest unread",
      }),
    );
    const total = await member
      .from("study_notifications")
      .select("id", { count: "exact", head: true });
    if (total.error) throw total.error;
    expect(total.count).toBe(1001);
    let page = await repository.studyNotifications({
      userId: ids[0],
      onlyUnread: true,
    });
    expect(page.items).toHaveLength(1);
    expect(page.items[0].documentTitle).toBe("Pagination fixture");
    expect(page.next).toBeUndefined();
    const latestId = page.items[0].id;
    const comments = Array.from({ length: 120 }, () => ({
      id: randomUUID(),
      thread_id: threadId,
      author: ids[1],
      body: "tie page",
    }));
    await checked(admin.from("comments").insert(comments));
    const tieCommentIds = comments.map((c) => c.id);
    await checked(
      admin
        .from("study_notifications")
        .update({ created_at: "2030-01-01T00:00:00.123456Z" })
        .in("comment_id", tieCommentIds),
    );
    page = await repository.studyNotifications({
      userId: ids[0],
      onlyUnread: true,
    });
    expect(page.items).toHaveLength(50);
    expect(page.next?.createdAt).toContain("123456");
    const observed: StudyNotification[] = [...page.items];
    const concurrent = randomUUID();
    await checked(
      admin.from("comments").insert({
        id: concurrent,
        thread_id: threadId,
        author: ids[1],
        body: "concurrent new",
      }),
    );
    await checked(
      admin
        .from("study_notifications")
        .update({ created_at: "2031-01-01T00:00:00.000001Z" })
        .eq("comment_id", concurrent),
    );
    while (page.next) {
      page = await repository.studyNotifications({
        userId: ids[0],
        onlyUnread: true,
        before: page.next,
      });
      observed.push(...page.items);
    }
    expect(observed).toHaveLength(121);
    expect(new Set(observed.map((n) => n.id)).size).toBe(121);
    expect(observed.some((n) => n.id === latestId)).toBe(true);
    const refreshed = await repository.studyNotifications({
      userId: ids[0],
      onlyUnread: true,
    });
    expect(refreshed.items[0].createdAt).toContain("2031-");
    const seen = refreshed.items[0].id;
    await repository.rpc("set_study_notification_read", {
      target: seen,
      seen: true,
    });
    const unread = await repository.studyNotifications({
      userId: ids[0],
      onlyUnread: true,
    });
    expect(unread.items.some((n) => n.id === seen)).toBe(false);
    const all = await repository.studyNotifications({
      userId: ids[0],
      onlyUnread: false,
    });
    expect(all.items[0].id).toBe(seen);
    expect(all.items[0].readAt).not.toBeNull();
    const allItems = [...all.items];
    let next = all.next;
    while (next) {
      const more = await repository.studyNotifications({
        userId: ids[0],
        onlyUnread: false,
        before: next,
      });
      allItems.push(...more.items);
      next = more.next;
    }
    expect(allItems).toHaveLength(1122);
    expect(new Set(allItems.map((n) => n.id)).size).toBe(1122);
    await repository.rpc("set_study_notification_read", {
      target: seen,
      seen: false,
    });
    expect(
      (
        await repository.studyNotifications({
          userId: ids[0],
          onlyUnread: true,
        })
      ).items[0].id,
    ).toBe(seen);
  } finally {
    await checked(admin.from("documents").delete().eq("id", documentId));
    for (const id of ids) {
      await checked(admin.auth.admin.deleteUser(id));
    }
  }
});
