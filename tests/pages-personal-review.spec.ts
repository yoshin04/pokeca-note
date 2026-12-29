import { chooseSelect } from "./choose-select";
import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import process from "node:process";
import { openConversationContext } from "./conversation-context";
test.skip(
  !process.env.POKECA_PAGES_URL || !existsSync(".env.cloud.local"),
  "Public asset and public configuration required",
);
const base = process.env.POKECA_PAGES_URL || "http://127.0.0.1:5191";
const api = new URL(
  existsSync(".env.cloud.local")
    ? readFileSync(".env.cloud.local", "utf8")
        .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
        .trim()
        .replace(/["']/g, "")
    : "https://abcdefghijklmnopqrst.supabase.co",
);
for (const width of [320, 375, 1440])
  test(`public personal review lifecycle ${width} (fixture Auth/REST/Storage)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const user = "10000000-0000-4000-8000-000000000001",
      owner = "10000000-0000-4000-8000-000000000002",
      environment = "20000000-0000-4000-8000-000000000001",
      source = "30000000-0000-4000-8000-000000000001",
      own = "30000000-0000-4000-8000-000000000002",
      practice = "40000000-0000-4000-8000-000000000001",
      secret = "40000000-0000-4000-8000-000000000002",
      oldThread = "50000000-0000-4000-8000-000000000001";
    const exp = Math.floor(Date.now() / 1000) + 3600,
      enc = (v: unknown) =>
        Buffer.from(JSON.stringify(v)).toString("base64url");
    const session = {
      access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: user, exp, role: "authenticated" })}.fixture`,
      refresh_token: "fixture",
      token_type: "bearer",
      expires_at: exp,
      expires_in: 3600,
      user: {
        id: user,
        aud: "authenticated",
        role: "authenticated",
        email: "fixture@example.invalid",
        app_metadata: {},
        user_metadata: {},
        created_at: "2026-01-01T00:00:00Z",
      },
    };
    await page.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${api.hostname.split(".")[0]}-auth-token`, session },
    );
    const d = {
      id: source,
      owner,
      title: "公開fixture他人の座学",
      kind: "video",
      scope: "core",
      published: true,
      snapshot: false,
      revision: 1,
      content_version: 1,
      environment_id: environment,
      plain: "確認対象の本文",
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "確認対象の本文" }],
          },
        ],
      },
      metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
    };
    const ownDoc = {
      ...structuredClone(d),
      id: own,
      owner: user,
      title: "公開fixture自分の座学",
    };
    let states: Record<string, unknown>[] = [
      {
        id: "other-state",
        document_id: source,
        user_id: owner,
        practice_id: null,
        content_version: 1,
        method: "comment",
      },
    ];
    const threads: Record<string, unknown>[] = [
        {
          id: oldThread,
          document_id: source,
          practice_id: practice,
          author: owner,
        },
      ],
      comments: Record<string, unknown>[] = [
        {
          id: "historic",
          thread_id: oldThread,
          author: user,
          body: "版が不明な過去コメント",
        },
      ];
    let lgtmRequests = 0;
    const mark = (p: unknown, method: string) => {
      states = states.filter(
        (s) =>
          !(
            s.user_id === user &&
            s.document_id === source &&
            (s.practice_id ?? null) === (p ?? null)
          ),
      );
      states.push({
        id: `state-${p ?? "base"}`,
        document_id: source,
        user_id: user,
        practice_id: p ?? null,
        content_version: d.content_version,
        method,
      });
    };
    await page.route(`${api.origin}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname,
        method = route.request().method();
      if (path.endsWith("/user")) return route.fulfill({ json: session.user });
      if (path.endsWith("/settings") && !path.startsWith("/rest"))
        return route.fulfill({ json: { external: { google: true } } });
      if (path.endsWith("/rpc/set_study_review")) {
        const q = route.request().postDataJSON();
        lgtmRequests++;
        if (
          q.target !== source ||
          ![null, practice].includes(q.practice) ||
          (q.reviewed && q.expected_version !== d.content_version)
        )
          return route.fulfill({
            status: 409,
            json: { message: "stale or forbidden fixture" },
          });
        await new Promise((resolve) => setTimeout(resolve, 200));
        if (q.reviewed) mark(q.practice, "lgtm");
        else
          states = states.filter(
            (s) =>
              !(
                s.user_id === user &&
                (s.practice_id ?? null) === (q.practice ?? null)
              ),
          );
        return route.fulfill({ json: null });
      }
      if (
        path.endsWith("/rpc/post_versioned_study_review") ||
        path.endsWith("/rpc/post_versioned_study_reply")
      ) {
        const q = route.request().postDataJSON();
        if (q.expected_version !== d.content_version)
          return route.fulfill({
            status: 409,
            json: { message: "stale fixture" },
          });
        const reply = !!q.target_thread;
        if (!reply)
          threads.push({
            id: q.request_id,
            document_id: source,
            practice_id: q.practice,
            author: user,
          });
        comments.push({
          id: q.request_id,
          thread_id: q.target_thread ?? q.request_id,
          author: user,
          body: q.comment_body,
        });
        return route.fulfill({ json: q.request_id });
      }
      if (method !== "GET") throw Error("Unexpected fixture mutation " + path);
      const table = path.split("/").at(-1);
      const tables: Record<string, unknown[]> = {
        profiles: [
          { id: user, role: "core", status: "active", display_name: "検証用" },
        ],
        environments: [
          {
            id: environment,
            name: "検証環境",
            format: "スタンダード",
            marks: ["H", "I", "J"],
            latest_mark: "J",
          },
        ],
        settings: [{ id: true, environment_id: environment }],
        documents: [d, ownDoc],
        practices: [
          { id: practice, title: "参加中の回", owner },
          { id: secret, title: "非参加の秘密の回", owner },
        ],
        participants: [{ practice_id: practice, user_id: user }],
        practice_studies: [
          { id: "p", document_id: source, practice_id: practice },
          { id: "s", document_id: source, practice_id: secret },
        ],
        study_review_states: states,
        threads,
        comments,
      };
      return route.fulfill({ json: tables[table ?? ""] ?? [] });
    });
    await page.goto(base);
    const queue = page.getByRole("combobox", { name: "表示対象", exact: true });
    await chooseSelect(queue, "unreviewed");
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await expect(page.locator(".document-grid")).not.toContainText(
      "非参加の秘密の回",
    );
    await page
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    expect(states.filter((s) => s.user_id === user)).toHaveLength(0);
    const lgtm = page.getByRole("button", {
      name: "確認しました",
      exact: true,
    });
    await lgtm.dblclick();
    await expect(
      page.getByRole("button", {
        name: "確認を取り消す",
        exact: true,
      }),
    ).toBeVisible();
    expect(lgtmRequests).toBe(1);
    await openConversationContext(page, practice);
    await lgtm.click();
    await expect(
      page.getByRole("button", {
        name: "確認を取り消す",
        exact: true,
      }),
    ).toBeVisible();
    if (width < 1000)
      await page
        .getByRole("button", { name: "本文へ戻る", exact: true })
        .click();
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await chooseSelect(queue, "unreviewed");
    await expect(page.locator(".document-grid article")).toHaveCount(0);
    d.title = "公開fixtureタイトル変更";
    d.revision++;
    await page.reload();
    await chooseSelect(queue, "unreviewed");
    await expect(page.locator(".document-grid article")).toHaveCount(0);
    d.content_version++;
    d.revision++;
    d.plain = "更新された本文";
    d.body.content[0].content[0].text = d.plain;
    await page.reload();
    await chooseSelect(queue, "unreviewed");
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await page
      .getByLabel("コメント", { exact: true })
      .fill("新版の確認コメント");
    await page
      .getByRole("button", { name: "コメントを投稿", exact: true })
      .click();
    await expect(lgtm).toBeVisible();
    await lgtm.click();
    await expect(
      page.getByRole("button", {
        name: "確認を取り消す",
        exact: true,
      }),
    ).toBeVisible();
    await openConversationContext(page, practice);
    const historic = page.getByRole("article").filter({
      has: page.getByText("版が不明な過去コメント", { exact: true }),
    });
    await revealControl(historic.getByLabel("返信", { exact: true }));
    await historic.getByLabel("返信", { exact: true }).fill("回別の確認返信");
    await historic.getByRole("button", { name: "返信", exact: true }).click();
    await expect(
      page.getByText("回別の確認返信", { exact: true }),
    ).toBeVisible();
    await openConversationContext(page, practice);
    await expect(
      page.getByRole("button", {
        name: "確認しました",
        exact: true,
      }),
    ).toBeVisible();
    await page.locator(".personal-review-state").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `test-results/pages-personal-review-${width}.png`,
    });
    await openConversationContext(page, "");
    await page
      .getByRole("button", { name: "確認を取り消す", exact: true })
      .click();
    await expect(lgtm).toBeVisible();
    expect(comments).toHaveLength(3);
    expect(states.filter((s) => s.user_id === user)).toEqual([
      expect.objectContaining({
        practice_id: practice,
        content_version: 1,
        method: "lgtm",
      }),
    ]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto(base + "/#/studies/" + own);
    await expect(lgtm).toHaveCount(0);
  });
