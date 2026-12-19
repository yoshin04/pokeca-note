import process from "node:process";
// Existing cross-screen flows explicitly discard unsaved form edits when navigating.
import { test, expect } from "@playwright/test";
test.skip(
  !process.env.POKECA_TEST_ASSETS,
  "Optional images must be prepared independently",
);
test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept());
});
import type { Locator } from "@playwright/test";
async function loaded(image: Locator) {
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((e) => (e as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
}
for (const width of [1440, 375])
  test(`Pokemon pair loads and persists on ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("http://127.0.0.1:5173");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    const sample = page.locator(".type-grid article").filter({
      has: page.getByRole("heading", { name: "ボムドラパ", exact: true }),
    });
    await loaded(sample.locator('img[alt="ヨノワール"]'));
    await loaded(sample.locator('img[alt="ドラパルト"]'));
    await page
      .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
      .click();
    await page.getByLabel("デッキ系統", { exact: true }).fill("ドラパルト");
    await page.getByLabel("型の名前（任意）").fill(`画像型${width}`);
    await page.getByRole("button", { name: "アイコンド", exact: true }).click();
    await page.getByLabel("日本語名でポケモンを検索").fill("よのわーる");
    await page
      .getByRole("button", { name: "ヨノワールを代表に選ぶ", exact: true })
      .click();
    await page.getByLabel("日本語名でポケモンを検索").fill("どらぱると");
    await page
      .getByRole("button", { name: "ドラパルトを代表に選ぶ", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "ドラパルトを代表に選ぶ", exact: true }),
    ).toBeDisabled();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["ヨノワール", "ドラパルト"]);
    await page
      .getByRole("button", { name: "メインとサブを入れ替える" })
      .click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["ドラパルト", "ヨノワール"]);
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    const own = page.locator(".type-grid article").filter({
      has: page.getByRole("heading", { name: `画像型${width}`, exact: true }),
    });
    await own.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["ドラパルト", "ヨノワール"]);
    await page.getByRole("button", { name: "サブを変更" }).click();
    await page.getByLabel("日本語名でポケモンを検索").fill("バシャーモ");
    await page
      .getByRole("button", { name: "バシャーモを代表に選ぶ", exact: true })
      .click();
    await page.getByRole("button", { name: "バシャーモを解除" }).click();
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await own.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["ドラパルト"]);
    await page.getByLabel("日本語名でポケモンを検索").fill("ヨノワール");
    await page
      .getByRole("button", { name: "ヨノワールを代表に選ぶ", exact: true })
      .click();
    await page
      .getByRole("button", { name: "メインとサブを入れ替える" })
      .click();
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await page.getByLabel("タイトル", { exact: true }).fill(`画像動画${width}`);
    await page
      .getByRole("combobox", { name: "種類", exact: true })
      .selectOption("video");
    await page
      .getByRole("combobox", { name: "使用デッキ", exact: true })
      .selectOption({ label: `ド 画像型${width}（ドラパルト）` });
    await page
      .getByRole("combobox", { name: "相手デッキ", exact: true })
      .selectOption({ label: "ラ タケルライコ" });
    await loaded(
      page.locator('.type-picker > .deck-display img[alt="ヨノワール"]'),
    );
    await loaded(
      page.locator('.type-picker > .deck-display img[alt="ドラパルト"]'),
    );
    await page.locator(".tiptap").fill("画像と名称を残す動画研究");
    await page.getByRole("button", { name: "保存する", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    const article = page.locator(".document-grid article");
    await loaded(article.locator('img[alt="ヨノワール"]'));
    await loaded(article.locator('img[alt="ドラパルト"]'));
    await loaded(article.locator('img[alt="タケルライコ"]'));
    await page.screenshot({
      path: `docs/pokemon-icons-${width}.png`,
      fullPage: true,
    });
  });
test("one sprite failure retains both names and the other image", async ({
  page,
}) => {
  await page.route("**/__pokemon/sprites/477.png", (route) => route.abort());
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  const sample = page.locator(".type-grid article").filter({
    has: page.getByRole("heading", { name: "ボムドラパ", exact: true }),
  });
  await sample.scrollIntoViewIfNeeded();
  await expect(
    sample.getByRole("img", { name: "ヨノワール（文字表示）", exact: true }),
  ).toBeVisible();
  await loaded(sample.locator('img[alt="ドラパルト"]'));
  await expect(sample).toContainText("ヨノワール");
  await expect(sample).toContainText("ドラパルト");
});
test("main-only and sub-only edits do not replace the other slot", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  await page
    .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
    .click();
  await page.getByLabel("デッキ系統", { exact: true }).fill("枠別変更テスト");
  for (const name of ["ドラパルト", "ヨノワール"]) {
    await page.getByLabel("日本語名でポケモンを検索").fill(name);
    await page
      .getByRole("button", { name: `${name}を代表に選ぶ`, exact: true })
      .click();
  }
  await page.getByRole("button", { name: "デッキ種類を保存" }).click();
  const row = page.locator(".type-grid article").filter({
    has: page.getByRole("heading", { name: "枠別変更テスト", exact: true }),
  });
  const save = async () => {
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
  };
  await row.getByRole("button", { name: "この種類・型を編集" }).click();
  await page.getByRole("button", { name: "メインを変更", exact: true }).click();
  await page.getByLabel("日本語名でポケモンを検索").fill("バシャーモ");
  await page
    .getByRole("button", { name: "バシャーモを代表に選ぶ", exact: true })
    .click();
  await save();
  await expect(
    page.locator(".pokemon-selected-list > div > strong"),
  ).toHaveText(["メインポケモン", "サブポケモン（任意）"]);
  await expect(
    page.locator(
      ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
    ),
  ).toHaveText(["バシャーモ", "ヨノワール"]);
  await page.getByRole("button", { name: "サブを変更", exact: true }).click();
  await page.getByLabel("日本語名でポケモンを検索").fill("タケルライコ");
  await page
    .getByRole("button", { name: "タケルライコを代表に選ぶ", exact: true })
    .click();
  await save();
  await expect(
    page.locator(
      ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
    ),
  ).toHaveText(["バシャーモ", "タケルライコ"]);
  await page
    .getByRole("button", { name: "タケルライコを解除", exact: true })
    .click();
  await save();
  await expect(
    page.locator(
      ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
    ),
  ).toHaveText(["バシャーモ"]);
});
