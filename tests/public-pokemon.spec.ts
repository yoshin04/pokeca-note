import { test, expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import process from "node:process";
test.skip(
  !process.env.POKECA_PAGES_URL || !existsSync(".env.cloud.local"),
  "Explicit production build and public cloud env required",
);
const base = process.env.POKECA_PAGES_URL || "http://127.0.0.1:5191";
const text = existsSync(".env.cloud.local")
  ? readFileSync(".env.cloud.local", "utf8")
  : "VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co";
const api = new URL(
  text
    .match(/^VITE_SUPABASE_URL=(.+)$/m)![1]
    .trim()
    .replace(/["']/g, ""),
);
const userId = "10000000-0000-4000-8000-000000000001";
const envId = "20000000-0000-4000-8000-000000000001";
async function loaded(image: Locator) {
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      image.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
}
for (const width of [375, 1440])
  test(`production public names/sprites and pair editing ${width} (fixture Auth/REST)`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(10000);
    await page.setViewportSize({ width, height: 900 });
    page.on("dialog", (dialog) => dialog.accept());
    const external: { url: string; hasCredential: boolean }[] = [];
    const cspErrors: string[] = [];
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /content security policy/i.test(message.text())
      )
        cspErrors.push(message.text());
    });
    page.on("request", (request) => {
      if (new URL(request.url()).hostname === "raw.githubusercontent.com")
        external.push({
          url: request.url(),
          hasCredential: Boolean(
            request.headers()["authorization"] ||
            request.headers()["apikey"] ||
            request.headers()["referer"],
          ),
        });
    });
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
    // Continuing users may retain a fresh seven-day species-only cache from older releases.
    await page.addInitScript(() => {
      const revision = "b5b860c21d16c158c53cf5a26bc576fac17ea1e9";
      for (const key of [
        `pokeca-pokemon-names-8ad646541e6b13fd4a51734ea7444bfd4da224be`,
        `pokeca-pokemon-names-v1-${revision}`,
        `pokeca-pokemon-names-mega-v2-${revision}`,
      ]) {
        if (!localStorage.getItem(key))
          localStorage.setItem(
            key,
            JSON.stringify({
              at: Date.now(),
              rows: [{ id: 6, name: "リザードン", english: "Charizard" }],
            }),
          );
      }
    });
    let types: Record<string, unknown>[] = [];
    await page.route(`${api.origin}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/auth/v1/settings")
        return route.fulfill({ json: { external: { google: true } } });
      if (path === "/auth/v1/user")
        return route.fulfill({ json: session.user });
      if (path.endsWith("/rpc/edit_deck_type")) {
        const body = route.request().postDataJSON();
        types = types.map((row) =>
          row.id === body.target ? { ...row, ...body.payload } : row,
        );
        return route.fulfill({
          json: types.find((row) => row.id === body.target),
        });
      }
      if (path.endsWith("/deck_types") && route.request().method() === "POST") {
        const row = {
          ...route.request().postDataJSON(),
          id: "30000000-0000-4000-8000-000000000001",
          owner: userId,
        };
        types.push(row);
        return route.fulfill({ status: 201, json: row });
      }
      const table = path.split("/").at(-1);
      const rows =
        table === "profiles"
          ? [
              {
                id: userId,
                display_name: "画像UI検証用",
                status: "active",
                role: "admin",
              },
            ]
          : table === "environments"
            ? [
                {
                  id: envId,
                  name: "検証用環境",
                  format: "スタンダード",
                  marks: ["H", "I", "J"],
                  latest_mark: "J",
                },
              ]
            : table === "settings"
              ? [{ id: "true", environment_id: envId }]
              : table === "deck_types"
                ? types
                : [];
      return route.fulfill({ json: rows });
    });
    await page.goto(base);
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
    await page.getByLabel("デッキ系統", { exact: true }).fill("ドラパルト");
    await page.getByLabel("型の名前（任意）").fill(`公開画像検証${width}`);
    await page
      .getByRole("button", { name: "メインポケモンを選ぶ", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox").fill("どらぱると");
    await expect(
      dialog.getByRole("option", { name: "ドラパルト", exact: true }),
    ).toBeVisible();
    await loaded(dialog.locator('img[alt="ドラパルト"]'));
    await page.screenshot({ path: `docs/public-pokemon-${width}-main.png` });
    await dialog
      .getByRole("option", { name: "ドラパルト", exact: true })
      .click();
    await page
      .getByRole("button", { name: "サブポケモンを選ぶ（任意）", exact: true })
      .click();
    await dialog.getByRole("searchbox").fill("ヨノワール");
    await loaded(dialog.locator('img[alt="ヨノワール"]'));
    await dialog
      .getByRole("option", { name: "ヨノワール", exact: true })
      .click();
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    expect(
      (types[0].representative_pokemon as { id: number }[]).map(
        (row) => row.id,
      ),
    ).toEqual([887, 477]);
    const row = page.locator(".type-grid article").filter({
      has: page.getByRole("heading", {
        name: `公開画像検証${width}`,
        exact: true,
      }),
    });
    expect(types[0].environment_id).toBe(envId);
    await expect(row.locator(".environment-summary")).toContainText("H・I・J");
    await loaded(row.locator('img[alt="ドラパルト"]'));
    await loaded(row.locator('img[alt="ヨノワール"]'));
    await page.screenshot({ path: `docs/public-pokemon-${width}-list.png` });
    await page.reload();
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["ドラパルト", "ヨノワール"]);
    await page
      .getByRole("button", { name: "メインを変更", exact: true })
      .click();
    await dialog.getByRole("searchbox").fill("ヨノワール");
    await expect(
      dialog.getByRole("option", { name: "ヨノワール", exact: true }),
    ).toBeDisabled();
    await dialog.getByRole("searchbox").fill("バシャーモ");
    await loaded(dialog.locator('img[alt="バシャーモ"]'));
    await dialog
      .getByRole("option", { name: "バシャーモ", exact: true })
      .click();
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    expect(
      (types[0].representative_pokemon as { id: number }[]).map(
        (row) => row.id,
      ),
    ).toEqual([257, 477]);
    const csvRequests = external.filter((request) =>
      request.url.endsWith("pokemon_species_names.csv"),
    );
    expect(csvRequests).toHaveLength(1);
    expect(
      external.filter((request) => request.url.endsWith(".csv")),
    ).toHaveLength(4);
    expect(
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find((key) =>
          key.startsWith("pokeca-pokemon-names-mega-v3-"),
        );
        if (!key) return 0;
        return JSON.parse(localStorage.getItem(key)!).rows.filter(
          (row: { english?: string }) => row.english?.includes("-mega"),
        ).length;
      }),
    ).toBe(97);
    expect(external.every((request) => !request.hasCredential)).toBe(true);
    expect(cspErrors).toEqual([]);
    await page.route("**/sprites/pokemon/257.png", (route) => route.abort());
    await page.reload();
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await expect(
      row.getByRole("img", { name: "バシャーモ（文字表示）", exact: true }),
    ).toBeVisible();
    await loaded(row.locator('img[alt="ヨノワール"]'));
    await page.screenshot({
      path: `docs/public-pokemon-${width}-fallback.png`,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    const inline = page.getByLabel("日本語名でポケモンを検索", { exact: true });
    const savedBefore = JSON.stringify(types);
    await inline.fill("メガシンカ");
    await expect(page.locator(".pokemon-options button")).toHaveCount(12);
    await page
      .getByRole("button", { name: "一致する全99件から選ぶ", exact: true })
      .click();
    await expect(dialog.getByRole("option")).toHaveCount(99);
    await dialog
      .getByRole("option", { name: "メガセグレイブ", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      dialog.getByRole("option", { name: "メガセグレイブ", exact: true }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "キャンセル", exact: true })
      .click();
    await inline.fill("めがりざーどん");
    await inline.press("Enter");
    await inline.dispatchEvent("compositionstart");
    await inline.dispatchEvent("keydown", {
      key: "Enter",
      code: "Enter",
      isComposing: true,
      keyCode: 229,
    });
    await inline.dispatchEvent("compositionend");
    expect(JSON.stringify(types)).toBe(savedBefore);
    await expect(
      page.getByRole("button", { name: "デッキ種類を保存", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "メインを変更", exact: true })
      .click();
    const search = dialog.getByRole("searchbox");
    for (const term of ["メガシンカ", "メガ進化", "めがしんかぽけもん"]) {
      await search.fill(term);
      await expect(dialog.getByRole("option")).toHaveCount(99);
    }
    for (const term of ["リザードン", "りざーどん", "メガリザードンex"]) {
      await search.fill(term);
      await expect(
        dialog.getByRole("option", { name: "メガリザードンX", exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByRole("option", { name: "メガリザードンY", exact: true }),
      ).toBeVisible();
    }
    await search.fill("めがりざーどんx");
    await expect(
      dialog.getByRole("option", { name: "メガリザードンX", exact: true }),
    ).toBeVisible();
    await search.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(search).toBeFocused();
    await search.dispatchEvent("compositionstart");
    await search.dispatchEvent("keydown", {
      key: "Enter",
      code: "Enter",
      isComposing: true,
      keyCode: 229,
    });
    await search.dispatchEvent("keydown", {
      key: "ArrowDown",
      code: "ArrowDown",
      isComposing: true,
      keyCode: 229,
    });
    await expect(search).toBeFocused();
    await search.dispatchEvent("compositionend");
    await search.press("Enter");
    await expect(dialog).toBeVisible();
    expect(JSON.stringify(types)).toBe(savedBefore);
    await loaded(dialog.locator('img[alt="メガリザードンX"]'));
    await page.screenshot({ path: `docs/public-mega-${width}-search.png` });
    await dialog
      .getByRole("option", { name: "メガリザードンX", exact: true })
      .click();
    await page.getByRole("button", { name: "サブを変更", exact: true }).click();
    await search.fill("メガリザードンY");
    await loaded(dialog.locator('img[alt="メガリザードンY"]'));
    await dialog
      .getByRole("option", { name: "メガリザードンY", exact: true })
      .click();
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    expect(
      (types[0].representative_pokemon as { id: number }[]).map((p) => p.id),
    ).toEqual([10034, 10035]);
    await loaded(row.locator('img[alt="メガリザードンX"]'));
    await loaded(row.locator('img[alt="メガリザードンY"]'));
    await page.screenshot({ path: `docs/public-mega-${width}-pair.png` });
    await page.reload();
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["メガリザードンX", "メガリザードンY"]);
    await page
      .getByRole("button", { name: "メインを変更", exact: true })
      .click();
    await search.fill("メガゲッコウガ");
    await loaded(dialog.locator('img[alt="メガゲッコウガ"]'));
    await dialog
      .getByRole("button", { name: "キャンセル", exact: true })
      .click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["メガリザードンX", "メガリザードンY"]);
    expect(cspErrors).toEqual([]);
  });
