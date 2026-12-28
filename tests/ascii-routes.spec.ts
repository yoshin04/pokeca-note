import { revealControl } from "./reveal-control";
import process from "node:process";
import { test, expect } from "@playwright/test";
for (const width of [375, 1440])
  test(`ASCII routes preserve old links, detail reload and form history ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(
      "http://127.0.0.1:5173/#/" + encodeURIComponent("座学ライブラリ") + "/",
    );
    await expect(page).toHaveURL(/#\/studies$/);
    await page.getByLabel("キーワード・タグ").fill("保持する条件");
    await page
      .getByRole("button", { name: "＋ 座学を書く", exact: true })
      .click();
    await expect(page).toHaveURL(/#\/studies\/new$/);
    await page.getByLabel("タイトル", { exact: true }).fill("英語ルート確認");
    await page.locator(".tiptap").fill("本文を保持する");
    page.once("dialog", (d) => d.dismiss());
    await page.goBack();
    await expect(page).toHaveURL(/#\/studies\/new$/);
    await expect(page.getByLabel("タイトル", { exact: true })).toHaveValue(
      "英語ルート確認",
    );
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page).toHaveURL(/#\/studies\/[a-z0-9-]+$/);
    const detail = page.url();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "英語ルート確認", exact: true }),
    ).toBeVisible();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "この座学を編集",
        exact: true,
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "この座学を編集",
        exact: true,
      })
      .click();
    await expect(page).toHaveURL(new RegExp(detail.split("#")[1] + "/edit$"));
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(page.getByLabel("キーワード・タグ")).toHaveValue("");
    await page.goto(
      "http://127.0.0.1:5173/#/" + encodeURIComponent("デッキ") + "/",
    );
    await expect(page).toHaveURL(/#\/deck-types$/);
    await page.goto("http://127.0.0.1:5173/#/%E0%A4%A");
    await expect(page).toHaveURL(/#\/studies$/);
    await expect(page.locator("body")).not.toContainText("URIError");
  });
test("cloud PC legacy route normalizes without changing real Auth callback path", async ({
  page,
}) => {
  test.skip(
    !process.env.POKECA_CLOUD_APP_ORIGIN,
    "Optional cloud app must be explicitly configured",
  );
  const origin = process.env.POKECA_CLOUD_APP_ORIGIN!;
  await page.goto(origin + "/#/" + encodeURIComponent("座学ライブラリ") + "/");
  await expect(page).toHaveURL(origin + "/#/studies");
  await expect(
    page.getByRole("button", { name: "Googleでログイン", exact: true }),
  ).toBeVisible();
});
