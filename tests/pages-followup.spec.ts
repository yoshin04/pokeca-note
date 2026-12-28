import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_PAGES_URL || "http://127.0.0.1:5191";
test.skip(
  !process.env.POKECA_PAGES_URL || !existsSync(".env.cloud.local"),
  "Explicit preview URL and public cloud configuration required",
);
const api = new URL(
  existsSync(".env.cloud.local")
    ? readFileSync(".env.cloud.local", "utf8")
        .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
        .trim()
        .replace(/["']/g, "")
    : "https://abcdefghijklmnopqrst.supabase.co",
);
for (const width of [320, 375, 1440])
  test(`preview notifications and explicit practice participation ${width} (fixture Auth/REST)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const user = "10000000-0000-4000-8000-000000000001",
      other = "10000000-0000-4000-8000-000000000002",
      env = "20000000-0000-4000-8000-000000000001",
      own = "30000000-0000-4000-8000-000000000001",
      source = "30000000-0000-4000-8000-000000000002",
      practice = "40000000-0000-4000-8000-000000000001",
      a = "60000000-0000-4000-8000-000000000001",
      b = "60000000-0000-4000-8000-000000000002";
    const exp = Math.floor(Date.now() / 1000) + 3600,
      enc = (x: unknown) =>
        Buffer.from(JSON.stringify(x)).toString("base64url");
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
      id: own,
      owner: user,
      title: "対応する本人の座学",
      kind: "matchup",
      scope: "private",
      published: true,
      revision: 1,
      content_version: 1,
      environment_id: env,
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "確認する本文" }],
          },
        ],
      },
      plain: "確認する本文",
      metadata: {
        unifiedBodyVersion: 1,
        deckTypeVersion: 1,
        used_type: { id: a },
        opponent_type: { id: b },
      },
    };
    const p = {
      id: practice,
      owner: other,
      title: "preview fixture練習",
      starts: new Date(Date.now() + 86400000).toISOString(),
      ends: new Date(Date.now() + 172800000).toISOString(),
      environment_id: env,
    };
    const notifications = [
      {
        id: "notification",
        recipient: user,
        document_id: own,
        thread_id: "thread",
        comment_id: "comment",
        kind: "comment",
        created_at: "2026-12-25T00:00:00Z",
        read_at: null as string | null,
      },
    ];
    let joined = false;
    let plans: Record<string, unknown>[] = [];
    let grants: Record<string, unknown>[] = [];
    let joinCalls = 0;
    await page.route(`${api.origin}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/user")) return route.fulfill({ json: session.user });
      if (path.endsWith("/settings") && !path.startsWith("/rest"))
        return route.fulfill({ json: { external: { google: true } } });
      if (path.includes("/rpc/")) {
        const name = path.split("/").at(-1),
          q = route.request().postDataJSON();
        if (name === "set_study_notification_read") {
          notifications[0].read_at = q.seen ? new Date().toISOString() : null;
          return route.fulfill({ json: null });
        }
        if (name === "practice_invitation_preview")
          return route.fulfill({
            json: {
              title: p.title,
              starts: p.starts,
              ends: p.ends,
              location: "架空の会場",
              time_zone: "Asia/Tokyo",
            },
          });
        if (name === "join_practice_link") {
          joined = true;
          joinCalls++;
          return route.fulfill({ json: practice });
        }
        if (name === "save_practice_plan") {
          expect(joined).toBe(true);
          expect(q.expected_revision).toBe(Number(plans[0]?.revision ?? 0));
          plans = [
            {
              id: "plan",
              practice_id: practice,
              user_id: user,
              used_type_id: q.used_type,
              opponent_type_id: q.opponent_type,
              status: q.next_status,
              revision: Number(plans[0]?.revision ?? 0) + 1,
            },
          ];
          return route.fulfill({ json: "plan" });
        }
        if (name === "share_study_reference") {
          expect(q.source).toBe(own);
          expect(q.target).toBe(practice);
          grants = [{ id: "grant", document_id: own, practice_id: practice }];
          return route.fulfill({ json: own });
        }
        throw Error("Unexpected fixture RPC " + name);
      }
      if (route.request().method() !== "GET")
        throw Error("Unexpected fixture mutation");
      if (path.endsWith("/study_notifications")) {
        const query = new URL(route.request().url()).searchParams;
        expect(query.get("recipient")).toBe(`eq.${user}`);
        if (query.get("select") === "id") {
          expect(query.get("limit")).toBe("100");
          expect(query.get("read_at")).toBe("is.null");
          return route.fulfill({
            json: notifications
              .filter((n) => !n.read_at)
              .map((n) => ({ id: n.id })),
          });
        }
        expect(query.get("order")).toBe("created_at.desc,id.desc");
        return route.fulfill({
          json: notifications
            .filter((n) => query.get("read_at") !== "is.null" || !n.read_at)
            .map((n) => ({
              ...n,
              document: { id: own, title: d.title },
              thread: { practice_id: null, practice: null },
            })),
        });
      }
      if (
        path.endsWith("/documents") &&
        new URL(route.request().url()).searchParams.has("id")
      )
        return route.fulfill({ json: d });
      const tables: Record<string, unknown[]> = {
        profiles: [
          { id: user, role: "core", status: "active", display_name: "fixture" },
        ],
        environments: [
          {
            id: env,
            name: "検証環境",
            format: "スタンダード",
            latest_mark: "J",
            marks: ["H", "I", "J"],
          },
        ],
        settings: [{ id: true, environment_id: env }],
        documents: [
          d,
          {
            ...d,
            id: source,
            owner: other,
            title: "他の人の座学",
            scope: "core",
          },
        ],
        practices: joined ? [p] : [],
        participants: joined ? [{ practice_id: practice, user_id: user }] : [],
        deck_types: [
          {
            id: a,
            owner: null,
            family: "A",
            name: "使用A",
            environment_id: env,
          },
          {
            id: b,
            owner: null,
            family: "B",
            name: "対面B",
            environment_id: env,
          },
        ],
        threads: [{ id: "thread", document_id: own, author: other }],
        comments: [
          {
            id: "comment",
            thread_id: "thread",
            author: other,
            body: "届いたコメント",
          },
        ],
        study_notifications: notifications,
        study_review_states: [],
        practice_plans: plans,
        practice_studies: grants,
      };
      if (
        path.endsWith("/threads") &&
        new URL(route.request().url()).searchParams.has("id")
      )
        return route.fulfill({ json: tables.threads[0] });
      return route.fulfill({
        json: tables[path.split("/").at(-1) ?? ""] ?? [],
      });
    });
    await page.goto(base + "/#/notifications");
    await expect(
      page.getByRole("heading", { name: "他の人の座学", exact: true }),
    ).toBeVisible();
    await page
      .locator("#notification-notification")
      .getByRole("button", { name: "座学を開く", exact: true })
      .click();
    await expect(page.locator(".tiptap")).toContainText("確認する本文");
    await expect(page.locator("#comment-comment")).toBeFocused();
    await expect(page.locator("#comment-comment")).toHaveText("届いたコメント");
    await page.goto(base + "/#/notifications");
    await page.getByRole("button", { name: "既読にする", exact: true }).click();
    await expect(
      page.getByText("表示するお知らせはありません。", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "他の人の座学", exact: true }),
    ).toBeVisible();
    await page.goto(base + "/?practiceInvite=" + "a".repeat(64));
    await expect(
      page.getByRole("heading", { name: p.title, exact: true }),
    ).toBeVisible();
    expect(page.url()).not.toContain("practiceInvite");
    expect(joinCalls).toBe(0);
    await page
      .getByRole("button", { name: "この練習に参加する", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "自分の使用・対面デッキ予定",
        exact: true,
      }),
    ).toBeVisible();
    expect(joinCalls).toBe(1);
    await chooseSelect(page.getByLabel("使用デッキ予定", { exact: true }), a);
    await chooseSelect(page.getByLabel("対面デッキ予定", { exact: true }), b);
    await page.getByRole("button", { name: "予定を提出", exact: true }).click();
    await expect(
      page.getByText(
        "この使用・対面デッキに対応する座学を、この回へ提出してください。",
        { exact: true },
      ),
    ).toBeVisible();
    await page.goto(base + "/#/studies/" + own);
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "座学を参加者に共有",
        exact: true,
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "座学を参加者に共有",
        exact: true,
      })
      .click();
    await expect.poll(() => grants.length).toBe(1);
    await page.goto(base + "/#/practices/" + practice);
    await expect(
      page.getByText("対応する座学をこの回へ提出済みです。", { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/preview-followup-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
