import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import process from "node:process";
test.skip(
  !process.env.POKECA_PAGES_URL || !existsSync(".env.cloud.local"),
  "Explicit public build and public configuration required",
);
const base = process.env.POKECA_PAGES_URL || "http://127.0.0.1:5193";
const env = existsSync(".env.cloud.local")
  ? readFileSync(".env.cloud.local", "utf8")
  : "VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co";
const api = new URL(
  env
    .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
    .trim()
    .replace(/["']/g, ""),
);
const owner = "10000000-0000-4000-8000-000000000001",
  environment = "20000000-0000-4000-8000-000000000001";
for (const width of [320, 375, 1440])
  test(`production selected review and snapshot deletion ${width} (fixture Auth/REST/Storage)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const exp = Math.floor(Date.now() / 1000) + 3600,
      enc = (v: unknown) =>
        Buffer.from(JSON.stringify(v)).toString("base64url");
    const session = {
      access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: owner, exp, role: "authenticated" })}.fixture`,
      refresh_token: "fixture",
      token_type: "bearer",
      expires_at: exp,
      expires_in: 3600,
      user: {
        id: owner,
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
    const practice = "30000000-0000-4000-8000-000000000001";
    let docs: Record<string, unknown>[] = [false, true].map((snapshot, i) => ({
      id: `40000000-0000-4000-8000-00000000000${i + 1}`,
      owner,
      revision: 1,
      title: i ? "公開fixture旧固定版" : "公開fixture原本",
      kind: "video",
      scope: snapshot ? "practice" : "private",
      practice_id: snapshot ? practice : null,
      snapshot,
      published: true,
      environment_id: environment,
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "😀選択する本文と残す文章" }],
          },
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "https://example.invalid/reference?private=kept#chapter",
              },
            ],
          },
        ],
      },
      plain:
        "😀選択する本文と残す文章\nhttps://example.invalid/reference?private=kept#chapter",
      metadata: {
        unifiedBodyVersion: 1,
        deckTypeVersion: 1,
        used_type: {
          id: `fixture-type-${i}`,
          family: "ドラパルト",
          variant: i ? "バシャ" : "ボム",
          name: i ? "バシャ" : "ボム",
          representative_pokemon: [{ id: 887, name: "ドラパルト" }],
        },
        opponent_type: {
          id: "fixture-opponent",
          family: "ライコ",
          variant: "",
          name: "ライコ",
        },
      },
    }));
    const threads: Record<string, unknown>[] = [],
      comments: Record<string, unknown>[] = [];
    let deletionAttempts = 0,
      postAttempts = 0,
      failPost = true;
    await page.route(`${api.origin}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname,
        method = route.request().method();
      if (path.endsWith("/user")) return route.fulfill({ json: session.user });
      if (path.endsWith("/settings") && !path.startsWith("/rest"))
        return route.fulfill({ json: { external: { google: true } } });
      if (path.endsWith("/rpc/post_study_review")) {
        postAttempts++;
        const q = route.request().postDataJSON();
        if (failPost) {
          failPost = false;
          return route.fulfill({
            status: 503,
            json: { message: "fixture post failure" },
          });
        }
        threads.push({
          id: q.request_id,
          document_id: q.target,
          practice_id: q.practice,
          anchor: q.quote_anchor,
          author: owner,
        });
        comments.push({
          id: q.request_id,
          thread_id: q.request_id,
          body: q.comment_body,
          author: owner,
        });
        return route.fulfill({ json: q.request_id });
      }
      if (path.endsWith("/rpc/delete_study")) {
        deletionAttempts++;
        const q = route.request().postDataJSON();
        await new Promise((resolve) => setTimeout(resolve, 250));
        docs = docs.filter((d) => d.id !== q.target);
        return route.fulfill({ json: null });
      }
      if (path.endsWith("/rpc/finish_study_deletion"))
        return route.fulfill({ json: null });
      if (path.startsWith("/storage/v1/object/list/"))
        return route.fulfill({ json: [] });
      if (method !== "GET") throw Error("Unexpected fixture mutation: " + path);
      const table = path.split("/").at(-1);
      const data =
        table === "profiles"
          ? [
              {
                id: owner,
                role: "core",
                status: "active",
                display_name: "検証用",
              },
            ]
          : table === "environments"
            ? [
                {
                  id: environment,
                  name: "検証環境",
                  format: "スタンダード",
                  marks: ["H", "I", "J"],
                  latest_mark: "J",
                },
              ]
            : table === "settings"
              ? [{ id: "true", environment_id: environment }]
              : table === "documents"
                ? docs
                : table === "threads"
                  ? threads
                  : table === "comments"
                    ? comments
                    : table === "practices"
                      ? [
                          {
                            id: practice,
                            owner,
                            title: "検証用の共有先",
                            starts: "2020-01-01T10:00:00Z",
                            ends: "2020-01-01T11:00:00Z",
                            environment_id: environment,
                          },
                        ]
                      : table === "participants"
                        ? [{ practice_id: practice, user_id: owner }]
                        : [];
      return route.fulfill({ json: data });
    });
    await page.goto(base);
    await expect(
      page.getByRole("button", { name: /ドラパルト.*2件の座学/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /ドラパルト.*2件の座学/ }).click();
    await page.getByRole("button", { name: "ボム", exact: true }).click();
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page.goBack();
    await expect(page.locator(".document-grid article")).toHaveCount(2);
    await page.goForward();
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page.getByRole("button", { name: "すべての型", exact: true }).click();
    await page.screenshot({
      path: `test-results/pages-dictionary-${width}.png`,
    });
    await page
      .getByText("公開fixture原本", { exact: true })
      .locator("..")
      .getByRole("button", { name: "読む・コメント" })
      .click();
    await expect(page.locator(".bookmark-card")).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "example.invalidを開く", exact: true }),
    ).toHaveAttribute(
      "href",
      "https://example.invalid/reference?private=kept#chapter",
    );
    const paragraph = page.locator(".tiptap p").first();
    await paragraph.scrollIntoViewIfNeeded();
    const coords = await paragraph.evaluate((el) => {
      const r = document.createRange();
      r.setStart(el.firstChild!, 0);
      r.setEnd(el.firstChild!, 6);
      const b = r.getBoundingClientRect();
      return { x: b.left + 1, y: b.top + b.height / 2, right: b.right - 1 };
    });
    await page.mouse.move(coords.x, coords.y);
    await page.mouse.down();
    await page.mouse.move(coords.right, coords.y, { steps: 15 });
    await page.mouse.up();
    await page
      .getByRole("button", { name: "選択範囲にコメント", exact: true })
      .click();
    const input = page.getByLabel("コメント", { exact: true });
    await input.fill("公開buildの選択レビュー");
    await page
      .getByRole("button", { name: "コメントを投稿", exact: true })
      .click();
    await expect(
      page.getByRole("status", { includeHidden: true }),
    ).toContainText("fixture post failure");
    await expect(input).toHaveValue("公開buildの選択レビュー");
    await page
      .getByRole("button", { name: "コメントを投稿", exact: true })
      .click();
    await expect(
      page.getByText("公開buildの選択レビュー", { exact: true }),
    ).toBeVisible();
    expect(postAttempts).toBe(2);
    expect(threads).toHaveLength(1);
    await page
      .getByRole("button", { name: "引用箇所へ移動", exact: true })
      .click();
    await expect(paragraph).toBeInViewport();
    await page.screenshot({
      path: `test-results/pages-selected-review-${width}.png`,
    });
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await page.evaluate(() => {
      location.hash = "#/my-studies";
    });
    await expect(
      page.getByRole("heading", { name: "自分の座学", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    ).toHaveCount(2);
    const oldCopy = page.getByRole("article").filter({
      has: page.getByRole("heading", {
        name: "公開fixture旧固定版",
        exact: true,
      }),
    });
    await revealControl(
      oldCopy.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    );
    await oldCopy
      .getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("元の座学や他のコピーは残ります。");
    await page.screenshot({
      path: `test-results/pages-list-delete-dialog-${width}.png`,
    });
    await dialog.press("Enter");
    expect(deletionAttempts).toBe(0);
    await dialog.getByRole("button", { name: "確定", exact: true }).click();
    await expect(
      dialog.getByRole("button", { name: "削除中…", exact: true }),
    ).toBeDisabled();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator(".result-count")).toBeFocused();
    await expect(page.locator(".result-count")).toContainText("1件の座学");
    await page
      .getByRole("button", { name: "← 使用デッキの索引へ", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: /ドラパルト.*1件の座学/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /ドラパルト.*1件の座学/ }).click();
    await page.locator(".document-grid article").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `test-results/pages-list-delete-${width}.png`,
      fullPage: true,
    });
    expect(deletionAttempts).toBe(1);
    expect(docs.map((d) => d.title)).toEqual(["公開fixture原本"]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
