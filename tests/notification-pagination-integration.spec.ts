import { test, expect } from "@playwright/test";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseRepository } from "../src/infrastructure/supabaseRepository";
import type { StudyNotification } from "../src/application/notifications/study-notifications";

test("real REST notification pages survive 1000 read rows, ties, new arrivals and read changes", async ({
  page: browser,
}) => {
  test.setTimeout(120000);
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
  let server: ChildProcess | undefined;
  const sharedDocument = randomUUID(),
    practiceA = randomUUID(),
    practiceB = randomUUID();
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
        publication_state: "published",
        id: documentId,
        owner: ids[0],
        title: "Pagination fixture",
        kind: "video",
        scope: "private",
        environment_id: "00000000-0000-0000-0000-000000000001",
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Quote fixture" }],
            },
          ],
        },
        plain: "Quote fixture",
        metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
      }),
    );
    await checked(
      admin.from("threads").insert({
        id: threadId,
        document_id: documentId,
        author: ids[1],
        anchor: {
          documentId,
          revision: 1,
          from: 0,
          to: 13,
          text: "Quote fixture",
          quote: "Quote fixture",
        },
      }),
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
    expect(await repository.unreadNotificationCount(ids[0])).toBe(100); // 1000 unread is truly above the 99+ boundary.
    expect(await repository.unreadNotificationCount(ids[1])).toBe(0); // Foreign recipient is still denied by RLS.
    await checked(
      admin
        .from("study_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("document_id", documentId),
    );
    expect(await repository.unreadNotificationCount(ids[0])).toBe(0);
    const latestComment = randomUUID();
    await checked(
      admin.from("comments").insert({
        id: latestComment,
        thread_id: threadId,
        author: ids[1],
        body: "latest unread",
      }),
    );
    expect(await repository.unreadNotificationCount(ids[0])).toBe(1);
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
    // Start only our own local app; never connect this regression to a cloud project.
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith("VITE_")),
    );
    server = spawn(
      "node",
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        "5197",
        "--strictPort",
        "--bypass-lock",
      ],
      {
        cwd: process.cwd(),
        env: {
          ...env,
          POKECA_PUBLIC_BUILD: "1",
          VITE_DATA_MODE: "supabase",
          VITE_SUPABASE_URL: status.API_URL,
          VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
        },
        stdio: "ignore",
      },
    );
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        if ((await fetch("http://127.0.0.1:5197")).ok) {
          ready = true;
          break;
        }
      } catch {
        /* only our local server */
      }
      await delay(100);
    }
    expect(ready).toBe(true);
    await browser.setViewportSize({ width: 375, height: 900 });
    await browser.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      {
        key: `sb-${new URL(status.API_URL).hostname.split(".")[0]}-auth-token`,
        session: login.data.session,
      },
    );
    await browser.goto("http://127.0.0.1:5197");
    await browser.getByRole("button", { name: "プロフィールメニュー" }).click();
    await browser
      .getByRole("button", { name: "お知らせ", exact: true })
      .click();
    await browser
      .locator(`#notification-${latestId}`)
      .getByRole("button", { name: "座学を開く", exact: true })
      .click();
    const targetComment = browser.locator(`#comment-${latestComment}`);
    await expect(targetComment).toHaveText("latest unread");
    await expect(targetComment).toBeFocused();
    await expect(targetComment).toBeInViewport();
    await expect
      .poll(() => browser.evaluate(() => CSS.highlights.has("review-target")))
      .toBe(true);
    await checked(
      admin.from("threads").update({ resolved: true }).eq("id", threadId),
    );
    await browser
      .getByRole("button", { name: "この会話を更新", exact: true })
      .click();
    await expect(targetComment).toBeVisible();
    await expect(
      browser.getByText("この会話は解決済みです。", { exact: false }),
    ).toBeVisible();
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
    for (const count of [5, 99, 100]) {
      await checked(
        admin
          .from("study_notifications")
          .update({ read_at: new Date().toISOString() })
          .eq("document_id", documentId),
      );
      await checked(
        admin
          .from("study_notifications")
          .update({ read_at: null })
          .in("comment_id", [
            latestComment,
            ...tieCommentIds.slice(0, count - 1),
          ]),
      );
      expect(await repository.unreadNotificationCount(ids[0])).toBe(count);
    }
    await checked(
      admin
        .from("study_notifications")
        .update({ read_at: null })
        .in("comment_id", [latestComment, ...tieCommentIds]),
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
    await browser
      .getByRole("button", { name: "この会話を更新", exact: true })
      .click();
    await expect(targetComment).toBeVisible();
    const firstComments = await repository.threadComments({ threadId });
    expect(firstComments.items).toHaveLength(50);
    const cursor = firstComments.next!;
    await checked(admin.from("comments").delete().eq("id", cursor));
    const following = await repository.threadComments({
      threadId,
      before: cursor,
    });
    expect(following.items).toHaveLength(50);
    expect(following.items.every((c) => c.id < cursor)).toBe(true);
    expect(
      following.items.some((c) =>
        firstComments.items.some((old) => old.id === c.id),
      ),
    ).toBe(false);
    await checked(admin.from("comments").delete().eq("id", latestComment));
    await browser
      .getByRole("button", { name: "この会話を更新", exact: true })
      .click();
    await expect(
      browser.getByText(
        "通知のコメントは削除されています。現在読める会話を表示します。",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(targetComment).toHaveCount(0);
    await checked(admin.from("threads").delete().eq("id", threadId));
    const removedThread = await repository.notificationConversation({
      documentId,
      threadId,
      commentId: latestComment,
    });
    expect(removedThread.status).toBe("unavailable");
    expect(removedThread.document?.id).toBe(documentId);
    await browser
      .getByRole("button", { name: "この会話を更新", exact: true })
      .click();
    await expect
      .poll(() =>
        browser.evaluate(() => ({
          active: document.activeElement?.id || document.activeElement?.tagName,
          dialogOpen: document
            .querySelector('dialog[aria-label="座学へのコメント"]')
            ?.hasAttribute("open"),
        })),
      )
      .toEqual({ active: "notification-unavailable", dialogOpen: true });
    await expect(
      browser.getByRole("alert").filter({
        hasText: "通知先の会話が削除されたか、閲覧できなくなりました。",
      }),
    ).toBeFocused();
    // One shared original, two round-specific conversations: membership in A never grants B.
    await checked(
      admin.from("practices").insert(
        [practiceA, practiceB].map((id) => ({
          id,
          owner: ids[1],
          title: "Context fixture",
          starts: "2035-01-01",
          ends: "2035-01-02",
          environment_id: "00000000-0000-0000-0000-000000000001",
        })),
      ),
    );
    await checked(
      admin.from("participants").insert([
        { practice_id: practiceA, user_id: ids[0] },
        { practice_id: practiceA, user_id: ids[1] },
        { practice_id: practiceB, user_id: ids[1] },
      ]),
    );
    await checked(
      admin.from("documents").insert({
        publication_state: "published",
        id: sharedDocument,
        owner: ids[1],
        title: "Shared context",
        kind: "video",
        scope: "private",
        environment_id: "00000000-0000-0000-0000-000000000001",
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "shared body" }],
            },
          ],
        },
        plain: "shared body",
        metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
      }),
    );
    await checked(
      admin.from("practice_studies").insert(
        [practiceA, practiceB].map((practice_id) => ({
          practice_id,
          document_id: sharedDocument,
          shared_by: ids[1],
        })),
      ),
    );
    const threadA = randomUUID(),
      threadB = randomUUID(),
      commentA = randomUUID(),
      commentB = randomUUID();
    await checked(
      admin.from("threads").insert([
        {
          id: threadA,
          document_id: sharedDocument,
          practice_id: practiceA,
          author: ids[0],
        },
        {
          id: threadB,
          document_id: sharedDocument,
          practice_id: practiceB,
          author: ids[1],
        },
      ]),
    );
    await checked(
      admin.from("comments").insert({
        thread_id: threadA,
        author: ids[0],
        body: "recipient participates",
      }),
    );
    await checked(
      admin.from("comments").insert([
        {
          id: commentA,
          thread_id: threadA,
          author: ids[1],
          body: "visible round A reply",
        },
        {
          id: commentB,
          thread_id: threadB,
          author: ids[1],
          body: "secret round B reply",
        },
      ]),
    );
    const targetA = {
      documentId: sharedDocument,
      threadId: threadA,
      commentId: commentA,
    };
    const targetB = {
      documentId: sharedDocument,
      threadId: threadB,
      commentId: commentB,
    };
    expect((await repository.notificationConversation(targetA)).status).toBe(
      "available",
    );
    expect((await repository.notificationConversation(targetB)).status).toBe(
      "unavailable",
    );
    expect(
      (await repository.threadComments({ threadId: threadB })).items,
    ).toHaveLength(0);
    const noticeA = await checked(
      member
        .from("study_notifications")
        .select("id")
        .eq("comment_id", commentA)
        .single(),
    );
    await browser.goto("http://127.0.0.1:5197");
    await browser.getByRole("button", { name: "プロフィールメニュー" }).click();
    await browser
      .getByRole("button", { name: "お知らせ", exact: true })
      .click();
    await browser
      .locator(`#notification-${noticeA.id}`)
      .getByRole("button", { name: "座学を開く", exact: true })
      .click();
    await expect(browser.locator(`#comment-${commentA}`)).toBeVisible();
    await expect(
      browser.getByText("secret round B reply", { exact: true }),
    ).toHaveCount(0);
    await checked(
      admin
        .from("practice_studies")
        .delete()
        .eq("document_id", sharedDocument)
        .eq("practice_id", practiceA),
    );
    await browser
      .getByRole("button", { name: "この会話を更新", exact: true })
      .click();
    await expect(browser.locator(`#comment-${commentA}`)).toHaveCount(0);
    expect((await repository.notificationConversation(targetA)).status).toBe(
      "unavailable",
    );
  } finally {
    server?.kill();
    await checked(
      admin.from("documents").delete().in("id", [documentId, sharedDocument]),
    );
    await checked(
      admin.from("practices").delete().in("id", [practiceA, practiceB]),
    );
    for (const id of ids) {
      await checked(admin.auth.admin.deleteUser(id));
    }
  }
});
