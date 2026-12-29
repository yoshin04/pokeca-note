import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
const publicBase = process.env.POKECA_PAGES_URL;
const base = publicBase || process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
const user = "10000000-0000-4000-8000-000000000001";
const practice = "30000000-0000-4000-8000-000000000001";
const environment = "20000000-0000-4000-8000-000000000001";
const members = [
  { id: user, display_name: "テスト管理者", role: "admin", status: "active" },
  {
    id: "member-a",
    display_name: "山田 あおい",
    role: "core",
    status: "active",
  },
  {
    id: "member-b",
    display_name: "山田 はるか とても長い会員表示名の折り返し確認",
    role: "guest",
    status: "active",
  },
  {
    id: "member-c",
    display_name: "参加済み会員",
    role: "core",
    status: "active",
  },
  {
    id: "member-d",
    display_name: "停止会員",
    role: "core",
    status: "suspended",
  },
  {
    id: "member-e",
    display_name: "承認待ち会員",
    role: "guest",
    status: "pending",
  },
];
for (const width of [320, 375, 1440]) {
  test(`member name search, multi add, existing, suspended, empty, cancel ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    if (publicBase) {
      const config = readFileSync(".env.cloud.local", "utf8");
      const api = new URL(
        config
          .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
          .trim()
          .replace(/["']/g, ""),
      );
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const encode = (value: unknown) =>
        Buffer.from(JSON.stringify(value)).toString("base64url");
      const session = {
        access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user, exp, role: "authenticated" })}.fixture`,
        refresh_token: "fixture-refresh",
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
        ({ key, session }) =>
          localStorage.setItem(key, JSON.stringify(session)),
        { key: `sb-${api.hostname.split(".")[0]}-auth-token`, session },
      );
      let participants = [
        { practice_id: practice, user_id: user },
        { practice_id: practice, user_id: "member-c" },
      ];
      let fail = true;
      let writes = 0;
      await page.route(`${api.origin}/**`, async (route) => {
        const path = new URL(route.request().url()).pathname;
        const table = path.split("/").at(-1);
        if (path.endsWith("/settings") && !path.includes("/rest/"))
          return route.fulfill({ json: { external: { google: true } } });
        if (path.endsWith("/user"))
          return route.fulfill({ json: session.user });
        if (path.endsWith("/rpc/admin_members"))
          return route.fulfill({ json: members });
        if (path.endsWith("/rpc/remove_participant")) {
          participants = participants.filter(
            (p) => p.user_id !== route.request().postDataJSON().member,
          );
          return route.fulfill({ json: null });
        }
        if (table === "participants" && route.request().method() === "POST") {
          writes++;
          const input = route.request().postDataJSON();
          // Commit followed by a lost response tests duplicate-safe retry.
          if (!participants.some((p) => p.user_id === input.user_id))
            participants.push(input);
          if (fail) {
            fail = false;
            return route.fulfill({
              status: 503,
              json: { message: "一時的な通信エラー" },
            });
          }
          await new Promise((resolve) => setTimeout(resolve, 150));
          return route.fulfill({ status: 201, body: "" });
        }
        const rows =
          table === "profiles"
            ? [members[0]]
            : table === "environments"
              ? [
                  {
                    id: environment,
                    name: "テスト環境",
                    format: "スタンダード",
                    marks: ["H", "I", "J"],
                    latest_mark: "J",
                  },
                ]
              : table === "settings"
                ? [{ id: "true", environment_id: environment }]
                : table === "practices"
                  ? [
                      {
                        id: practice,
                        owner: user,
                        title: "参加者の操作確認",
                        starts: "2020-01-01T10:00:00Z",
                        ends: "2020-01-01T11:00:00Z",
                        environment_id: environment,
                      },
                    ]
                  : table === "participants"
                    ? participants
                    : [];
        return route.fulfill({ json: rows });
      });
      await page.goto(base);
      await page.getByRole("button", { name: "練習", exact: true }).click();
      await page.getByRole("button", { name: "詳細・参加者・座学" }).click();
      await page.locator(".participant-management > summary").click();
      await page.getByRole("checkbox", { name: /山田 あおい/ }).check();
      await page.getByRole("checkbox", { name: /山田 はるか/ }).check();
      const add = page.getByRole("button", { name: "選択した2人を追加する" });
      await add.evaluate((button) => {
        button.click();
        button.click();
        button.click();
      });
      await expect(page.getByRole("alert")).toContainText(
        "未完了の選択を残しています",
      );
      expect(writes).toBe(1);
      await expect(
        page.getByRole("checkbox", { name: /山田 あおい/ }),
      ).toBeDisabled();
      await expect(
        page.getByRole("checkbox", { name: /山田 はるか/ }),
      ).toBeChecked();
      await page.getByRole("button", { name: "選択した1人を追加する" }).click();
      await expect(
        page.getByText("1人を参加者に追加しました", { exact: true }),
      ).toBeVisible();
      expect(participants.filter((p) => p.user_id === "member-a")).toHaveLength(
        1,
      );
      expect(participants.filter((p) => p.user_id === "member-b")).toHaveLength(
        1,
      );
      expect(writes).toBe(2);
      // Reset via cancel so the normal flow below tests selecting names again.
      for (const name of ["山田 あおい", "山田 はるか"])
        await page
          .locator(".practice-member-current")
          .filter({ hasText: name })
          .getByRole("button", { name: "参加を取り消す" })
          .click();
    } else {
      await page.goto(base);
      await page.evaluate(
        ({ members, practice, environment, user }) => {
          const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
          // Demo actor has the fixed ID demo.
          state.profiles = members.map((m) =>
            m.id === user ? { ...m, id: "demo" } : m,
          );
          state.practices = [
            {
              id: practice,
              owner: "demo",
              title: "参加者の操作確認",
              starts: "2020-01-01T10:00:00Z",
              ends: "2020-01-01T11:00:00Z",
              environment_id: state.settings[0].environment_id || environment,
            },
          ];
          state.participants = [
            { practice_id: practice, user_id: "demo" },
            { practice_id: practice, user_id: "member-c" },
          ];
          localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
        },
        { members, practice, environment, user },
      );
      await page.goto(`${base}/#/practices`);
      await page.reload();
      await page.getByRole("button", { name: "詳細・参加者・座学" }).click();
      await page.locator(".participant-management > summary").click();
    }
    await expect(
      page.getByRole("checkbox", { name: /参加済み会員/ }),
    ).toBeDisabled();
    await expect(
      page.getByRole("checkbox", { name: /停止会員/ }),
    ).toBeDisabled();
    await expect(
      page.getByRole("checkbox", { name: /承認待ち会員/ }),
    ).toBeDisabled();
    const search = page.getByRole("searchbox", { name: "会員名で検索" });
    await search.fill("山田");
    await search.press("Enter");
    await search.dispatchEvent("compositionstart");
    await search.dispatchEvent("keydown", {
      key: "Enter",
      code: "Enter",
      keyCode: 229,
      isComposing: true,
    });
    await search.dispatchEvent("compositionend");
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await page.getByRole("checkbox", { name: /山田 あおい/ }).check();
    await search.fill("結果のない検索");
    await expect(
      page.getByText("該当する会員がいません。検索語を変更してください。"),
    ).toBeVisible();
    await expect(page.getByText(/選択中 1人/)).toBeVisible();
    await search.fill("山田");
    await page.getByRole("checkbox", { name: /山田 はるか/ }).check();
    await page.screenshot({
      path: `/tmp/item118-after-${publicBase ? "pages" : "demo"}-${width}.png`,
      fullPage: true,
    });
    const add = page.getByRole("button", { name: "選択した2人を追加する" });
    await add.evaluate((button) => {
      button.click();
      button.click();
      button.click();
    });
    await expect(
      page.getByText("2人を参加者に追加しました", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "参加者 4人", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /山田 あおい/ }),
    ).toBeDisabled();
    await page
      .locator(".practice-member-current")
      .filter({ hasText: "山田 あおい" })
      .getByRole("button", { name: "参加を取り消す" })
      .click();
    await expect(
      page.getByRole("heading", { name: "参加者 3人", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /山田 あおい/ }),
    ).toBeEnabled();
    await expect(
      page.getByRole("checkbox", { name: /山田 あおい/ }),
    ).not.toBeChecked();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
