import { revealControl } from "./reveal-control";
import process from "node:process";
import { chooseSelect } from "./choose-select";
// Existing cross-screen flows explicitly discard unsaved form edits when navigating.
// Deck builder was withdrawn by the user; these cover the intended deck-type flow.
import { test, expect } from "@playwright/test";
const demoURL = process.env.POKECA_UI_URL || "http://127.0.0.1:5173";
test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept());
});
for (const size of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 375, height: 812 },
])
  test(`${size.name} deck types register, edit, select and filter both sides`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto(`${demoURL}`);
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await expect(
      page.getByText("カードでデッキを作る", { exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "レギュレーション", exact: true }),
    ).toContainText("Hレギュ");
    await expect(page.locator(".environment-summary")).toContainText("H・I・J");
    await chooseSelect(
      page.getByRole("combobox", { name: "レギュレーション", exact: true }),
      { label: "エクストラ" },
    );
    await expect(page.locator(".environment-summary")).toContainText(
      "標準マーク制限なし",
    );
    await page.getByLabel("デッキ系統", { exact: true }).fill("ドラパルト");
    await page.getByLabel("型の名前（任意）").fill("研究ドラパ");
    await page.getByRole("button", { name: "アイコンド", exact: true }).click();
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await page.getByLabel("デッキ種類を名称検索").fill("研究ドラパ");
    const row = page.locator("article").filter({
      has: page.getByRole("heading", { name: "研究ドラパ", exact: true }),
    });
    await expect(row.locator(".environment-summary")).toContainText(
      "エクストラ",
    );
    await page.reload();
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.getByRole("combobox", { name: "レギュレーション", exact: true }),
    ).toContainText("エクストラ");
    await chooseSelect(
      page.getByRole("combobox", { name: "レギュレーション", exact: true }),
      { label: "Hレギュ（本人指定） · 現行" },
    );
    await page
      .getByRole("textbox", { name: "型の名前（任意）", exact: true })
      .fill("研究ドラパ改");
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect(
      page.getByRole("heading", { name: "研究ドラパ改", exact: true }),
    ).toBeVisible();
    await page.getByLabel("デッキ種類を名称検索").fill("");
    await page.screenshot({
      path: `docs/${size.name}-deck-types.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await page.getByLabel("タイトル", { exact: true }).fill(`${size.name}対面`);
    await chooseSelect(
      page.getByRole("combobox", { name: "使用デッキ", exact: true }),
      { label: "ド 研究ドラパ改（ドラパルト）" },
    );
    await chooseSelect(
      page.getByRole("combobox", { name: "相手デッキ", exact: true }),
      { label: "ラ タケルライコ" },
    );
    await page.locator(".tiptap").fill("対面の方針を本文ひとつで残す");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByRole("button", { name: "読む・コメント" }).click();
    await revealControl(
      page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "この座学を編集" })
      .click();
    await expect(
      page
        .getByRole("combobox", { name: "使用デッキ", exact: true })
        .locator("..")
        .locator("select"),
    ).toHaveValue(/.+/);
    await expect(
      page
        .getByRole("combobox", { name: "相手デッキ", exact: true })
        .locator("..")
        .locator("select"),
    ).toHaveValue("60000000-0000-0000-0000-000000000005");
    if (size.name === "desktop") {
      const meta = await page.locator(".study-meta").boundingBox(),
        body = await page.locator(".study-body").boundingBox();
      expect(body!.x).toBeGreaterThan(meta!.x + meta!.width);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({
      path: `docs/${size.name}-types-study.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "資料の種類", exact: true }),
    ).toBeHidden();
    await page.getByText("詳細条件", { exact: true }).click();
    await expect(
      page.getByRole("combobox", { name: "使用型で絞り込み", exact: true }),
    ).toBeDisabled();
    await chooseSelect(
      page.getByRole("combobox", { name: "使用系統で絞り込み", exact: true }),
      "ドラパルト",
    );
    await chooseSelect(
      page.getByRole("combobox", { name: "使用型で絞り込み", exact: true }),
      "研究ドラパ改",
    );
    await chooseSelect(
      page.getByRole("combobox", { name: "相手系統で絞り込み", exact: true }),
      "タケルライコ",
    );
    await expect(page.locator(".result-count")).toContainText("1件の座学");
    await page
      .getByRole("button", { name: "使用：ドラパルトを解除", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "使用型で絞り込み", exact: true }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "条件をすべて解除" }).click();
    const select = page.getByRole("combobox", {
      name: "形式で絞り込み",
      exact: true,
    });
    expect(
      parseInt(await select.evaluate((e) => getComputedStyle(e).paddingRight)),
    ).toBeGreaterThanOrEqual(16);
    await select.focus();
    await expect(select).toBeFocused();
    await select.press("Tab");
    await expect(select).not.toBeFocused();
    await page.screenshot({
      path: `docs/${size.name}-dictionary.png`,
      fullPage: true,
    });
  });
