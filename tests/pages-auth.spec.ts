import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import process from "node:process";
const base = process.env.POKECA_PAGES_URL || "http://127.0.0.1:5191";
test.skip(
  !process.env.POKECA_PAGES_URL || !existsSync(".env.cloud.local"),
  "Set POKECA_PAGES_URL to a production build and configure the public cloud env locally",
);
const env = existsSync(".env.cloud.local")
  ? readFileSync(".env.cloud.local", "utf8")
  : "VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co";
const api = new URL(
  env
    .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
    .replace(/["']/g, "")
    .trim(),
);
const userId = "10000000-0000-4000-8000-000000000001";

for (const width of [375, 1440])
  test(`production static assets and anonymous entry ${width}`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await expect(
      page.getByRole("button", { name: "Googleでログイン", exact: true }),
    ).toBeEnabled();
    expect(
      await page.evaluate(() => ({
        secure: window.isSecureContext,
        subtle: Boolean(crypto.subtle),
        overflow: document.documentElement.scrollWidth > innerWidth,
      })),
    ).toEqual({ secure: true, subtle: true, overflow: false });
    await expect(page.locator("nav")).toHaveCount(0);
    const assets = await page
      .locator("script[src],link[rel=stylesheet]")
      .evaluateAll((elements) =>
        elements.map((e) => e.getAttribute("src") || e.getAttribute("href")!),
      );
    for (const asset of assets) {
      const response = await request.get(new URL(asset, base).href);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toMatch(/javascript|css/);
    }
    await page.screenshot({ path: `docs/pages-production-login-${width}.png` });
  });

test("production login, callback, invite retention and S256 use the app origin", async ({
  page,
}) => {
  await page.route(`${api.origin}/auth/v1/settings`, (r) =>
    r.fulfill({ json: { external: { google: true } } }),
  );
  const token = "a".repeat(64);
  await page.goto(`${base}/?invite=${token}#/studies`);
  await expect(
    page.getByRole("button", { name: "Googleでログイン", exact: true }),
  ).toBeEnabled();
  expect(
    await page.evaluate(() => sessionStorage.getItem("pokeca-pending-invite")),
  ).toBe(token);
  expect(new URL(page.url()).searchParams.has("invite")).toBe(false);
  await expect(page.locator("nav")).toHaveCount(0);
  await expect(page.getByText("デモ", { exact: false })).toHaveCount(0);
  let destination: URL | undefined;
  await page.route(`${api.origin}/auth/v1/authorize**`, (route) => {
    destination = new URL(route.request().url());
    return route.fulfill({
      contentType: "text/html",
      body: "<p>Intercepted OAuth start; no Google consent performed.</p>",
    });
  });
  await page
    .getByRole("button", { name: "Googleでログイン", exact: true })
    .click();
  await expect
    .poll(() => destination?.searchParams.get("provider"))
    .toBe("google");
  expect(destination!.searchParams.get("redirect_to")).toBe(
    `${new URL(base).origin}/auth/callback`,
  );
  expect(
    destination!.searchParams.get("code_challenge_method")?.toLowerCase(),
  ).toBe("s256");
  expect(destination!.searchParams.get("code_challenge")).toMatch(
    /^[A-Za-z0-9_-]{43}$/,
  );
  const callback = await page.request.get(
    `${base}/auth/callback?error=access_denied`,
    { maxRedirects: 0 },
  );
  expect(callback.status()).toBe(200);
  expect(callback.headers()["location"]).toBeUndefined();
  await page.goto(`${base}/auth/callback?error=access_denied`);
  await expect(page.getByRole("status")).toContainText("キャンセル");
  expect(new URL(page.url()).pathname).toBe("/");
});

for (const [status, role] of [
  ["active", "admin"],
  ["active", "guest"],
  ["pending", "guest"],
  ["suspended", "guest"],
]) {
  test(`production account presentation ${status}/${role} with mocked Auth/REST`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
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
      ({ session, key }) => localStorage.setItem(key, JSON.stringify(session)),
      { session, key: `sb-${api.hostname.split(".")[0]}-auth-token` },
    );
    await page.route(`${api.origin}/**`, (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/logout")) return route.fulfill({ status: 204 });
      if (path.endsWith("/settings"))
        return route.fulfill({ json: { external: { google: true } } });
      if (path.endsWith("/user")) return route.fulfill({ json: session.user });
      return route.fulfill({
        json: path.endsWith("/profiles")
          ? [{ id: userId, display_name: "検証用アカウント", status, role }]
          : [],
      });
    });
    await page.goto(base);
    if (status === "active")
      await expect(
        page.getByRole("button", { name: /^お知らせを開く/, exact: true }),
      ).toBeVisible();
    else
      await expect(
        page.getByRole("button", { name: /^お知らせを開く/, exact: true }),
      ).toHaveCount(0);
    const trigger = page.getByRole("button", { name: "プロフィールメニュー" });
    await expect(trigger).toBeVisible();
    if (status === "active") {
      await expect(
        page.getByRole("button", { name: "＋ 座学を書く" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "メンバー", exact: true }),
      ).toHaveCount(role === "admin" ? 1 : 0);
    } else {
      await expect(
        page.getByRole("heading", {
          name:
            status === "pending"
              ? "管理者の承認をお待ちください"
              : "利用停止中です",
        }),
      ).toBeVisible();
      await expect(page.locator("nav")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "＋ 座学を書く" }),
      ).toHaveCount(0);
    }
    await trigger.click();
    await page.keyboard.press("End");
    await expect(
      page.getByRole("button", { name: "ログアウト", exact: true }),
    ).toBeFocused();
    await page.screenshot({
      path: `docs/pages-account-${status}-${role}-375.png`,
    });
    await page.getByRole("button", { name: "ログアウト", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Googleでログイン", exact: true }),
    ).toBeVisible();
  });
}
