import { test, expect } from "@playwright/test";
for (const width of [375, 1440])
  test(`only active route mounts its feature form ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("http://127.0.0.1:5173/");
    await expect(page.getByLabel("キーワード・タグ")).toBeVisible();
    await expect(page.getByLabel("デッキ系統", { exact: true })).toHaveCount(0);
    await expect(page.locator(".tiptap")).toHaveCount(0);
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await page
      .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
      .click();
    await expect(page.getByLabel("デッキ系統", { exact: true })).toBeVisible();
    await expect(page.getByLabel("キーワード・タグ")).toHaveCount(0);
    await expect(page.locator(".tiptap")).toHaveCount(0);
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page
      .getByRole("button", { name: "＋ 座学を書く", exact: true })
      .click();
    await expect(page.locator(".tiptap")).toBeVisible();
    await expect(page.getByLabel("デッキ系統", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("キーワード・タグ")).toHaveCount(0);
  });
