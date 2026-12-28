import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import process from "node:process";
test.skip(
  !process.env.POKECA_PAGES_URL || !existsSync(".env.cloud.local"),
  "Explicit public build origin required",
);
const base = process.env.POKECA_PAGES_URL || "http://127.0.0.1:5193";
const config = existsSync(".env.cloud.local")
  ? readFileSync(".env.cloud.local", "utf8")
  : "VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co";
const api = new URL(
  config
    .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
    .trim()
    .replace(/["']/g, ""),
);
const userId = "10000000-0000-4000-8000-000000000001",
  environmentId = "20000000-0000-4000-8000-000000000001";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
  "base64",
);
for (const width of [320, 375, 1440])
  test(`public build explicit image save, reference share, edit and revoke ${width} (fixture Auth/REST/Storage)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const session = {
      access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, exp, role: "authenticated" })}.fixture`,
      refresh_token: "fixture-refresh",
      token_type: "bearer",
      expires_at: exp,
      expires_in: 3600,
      user: {
        id: userId,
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
    let docs: Record<string, unknown>[] = [],
      pending: Record<string, unknown>[] = [],
      references: Record<string, unknown>[] = [];
    const practiceId = "30000000-0000-4000-8000-000000000001";
    let creates = 0,
      edits = 0,
      uploads = 0;
    await page.route(`${api.origin}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname,
        method = route.request().method();
      if (path.endsWith("/settings"))
        return route.fulfill({ json: { external: { google: true } } });
      if (path.endsWith("/user")) return route.fulfill({ json: session.user });
      if (path.endsWith("/rpc/share_study_reference")) {
        const input = route.request().postDataJSON();
        if (!references.length)
          references = [
            {
              id: "fixture-reference",
              practice_id: input.target,
              document_id: input.source,
            },
          ];
        return route.fulfill({ json: input.source });
      }
      if (path.endsWith("/rpc/unshare_study_reference")) {
        references = [];
        return route.fulfill({ json: null });
      }
      if (path.endsWith("/rpc/create_document_once")) {
        creates++;
        const input = route.request().postDataJSON();
        docs = [
          {
            ...input.payload,
            id: input.target,
            owner: userId,
            revision: 1,
            published: true,
          },
        ];
        return route.fulfill({ json: docs[0] });
      }
      if (path.endsWith("/rpc/edit_document")) {
        edits++;
        const input = route.request().postDataJSON();
        docs = [
          {
            ...input.payload,
            id: input.target,
            owner: userId,
            revision: Number(docs[0].revision) + 1,
            published: true,
          },
        ];
        pending = [];
        return route.fulfill({ json: docs[0] });
      }
      if (path.endsWith("/study_pending_uploads") && method === "POST") {
        pending = [route.request().postDataJSON()];
        return route.fulfill({ status: 201, json: pending });
      }
      if (method === "POST" && path.startsWith("/storage/v1/object/sign/"))
        return route.fulfill({
          json: {
            signedURL: "/object/sign/study-images/fixture.png?token=fixture",
          },
        });
      if (path === "/storage/v1/object/sign/study-images/fixture.png")
        return route.fulfill({ contentType: "image/png", body: png });
      if (path.startsWith("/storage/v1/object/study-images/")) {
        uploads++;
        return route.fulfill({ json: { Key: "fixture" } });
      }
      const table = path.split("/").at(-1);
      const rows =
        table === "profiles"
          ? [
              {
                id: userId,
                role: "core",
                status: "active",
                display_name: "検証用アカウント",
              },
            ]
          : table === "environments"
            ? [
                {
                  id: environmentId,
                  name: "検証環境",
                  format: "スタンダード",
                  marks: ["H", "I", "J"],
                  latest_mark: "J",
                },
              ]
            : table === "settings"
              ? [{ id: "true", environment_id: environmentId }]
              : table === "documents"
                ? docs
                : table === "study_pending_uploads"
                  ? pending
                  : table === "practice_studies"
                    ? references
                    : table === "practices"
                      ? [
                          {
                            id: practiceId,
                            owner: userId,
                            title: "共有先の練習",
                            starts: "2020-01-01T10:00:00Z",
                            ends: "2020-01-01T11:00:00Z",
                            environment_id: environmentId,
                          },
                        ]
                      : table === "participants"
                        ? [{ practice_id: practiceId, user_id: userId }]
                        : [];
      return route.fulfill({ json: rows });
    });
    await page.goto(base);
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await page.getByLabel("タイトル", { exact: true }).fill("明示保存の検証");
    await page.getByLabel("タイトル", { exact: true }).press("Enter");
    await page.locator(".tiptap").fill("本文の最初の行");
    await page.locator(".tiptap").press("End");
    await page.locator(".tiptap").press("Enter");
    await page.keyboard.insertText("本文の次の行");
    await page.getByLabel("本文画像（保存前に選択できます）").setInputFiles({
      name: "fixture.png",
      mimeType: "image/png",
      buffer: png,
    });
    await expect(page.locator(".tiptap img")).toBeVisible();
    expect(creates).toBe(0);
    expect(uploads).toBe(0);
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
    await expect(page.getByRole("status")).toHaveText("保存しました");
    expect(creates).toBe(1);
    expect(edits).toBe(1);
    expect(uploads).toBe(1);
    const id = docs[0].id;
    const originalBody = JSON.stringify(docs[0].body);
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "座学を参加者に共有",
      }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "座学を参加者に共有" })
      .evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
    await expect(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      }),
    ).toBeVisible();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "座学を参加者に共有",
      }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "座学を参加者に共有" })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    expect(references).toHaveLength(1);
    expect(docs).toHaveLength(1);
    expect(JSON.stringify(docs[0].body)).toBe(originalBody);
    expect(uploads).toBe(1);
    await revealControl(
      page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "この座学を編集" })
      .click();
    await page.getByLabel("タイトル", { exact: true }).fill("同じ資料を更新");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("heading", { name: "同じ資料を更新", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "練習", exact: true }).click();
    await page.getByRole("button", { name: "詳細・参加者・座学" }).click();
    await page
      .getByRole("button", { name: "同じ資料を更新（原本・最新）" })
      .click();
    await expect(
      page.getByRole("heading", { name: "同じ資料を更新", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".tiptap img")).toBeVisible();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      })
      .click();
    await expect(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      }),
    ).toHaveCount(0);
    expect(references).toHaveLength(0);
    expect(docs).toHaveLength(1);
    expect(docs[0].id).toBe(id);
    expect(creates).toBe(1);
    expect(uploads).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
