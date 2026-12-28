import { chooseSelect } from "./choose-select";
import { test, expect } from "@playwright/test";
import process from "node:process";
test.skip(
  !process.env.POKECA_UI_URL,
  "Set POKECA_UI_URL to an isolated demo server",
);
const url = process.env.POKECA_UI_URL || "http://127.0.0.1:5190";
test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept());
});
for (const width of [320, 360, 375, 390, 430, 1440]) {
  test(`content, native selects and account actions at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    if (process.env.POKECA_BEFORE_URL) {
      await page.goto(process.env.POKECA_BEFORE_URL);
      await page.screenshot({ path: `docs/pages-before-${width}-library.png` });
      await page.getByRole("button", { name: "＋ 座学を書く" }).click();
      await page
        .getByRole("combobox", { name: "使用デッキ", exact: true })
        .scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `docs/pages-before-${width}-deck-selection.png`,
      });
    }
    await page.goto(url);
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toBeVisible();
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      state.deck_types[0].name =
        "非常に長いデッキ種類の名称をスマホ画面で最後まで確認するための検証";
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    });
    await page.reload();
    const trigger = page.getByRole("button", { name: "プロフィールメニュー" });
    await trigger.click();
    await expect(
      page.getByRole("button", { name: "最新情報を取得" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.press("Enter");
    await page.locator(".app-header > strong").click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    const inspect = async (screen: string) => {
      const dimensions = await page
        .locator(
          "select:not([aria-hidden=true]):visible, .select-trigger:visible",
        )
        .evaluateAll((elements) =>
          elements.map((e) => {
            const box = e.getBoundingClientRect(),
              style = getComputedStyle(e);
            return {
              width: box.width,
              height: box.height,
              font: Number.parseFloat(style.fontSize),
              parent: e.parentElement!.getBoundingClientRect().width,
            };
          }),
        );
      for (const d of dimensions) {
        expect(d.height).toBeGreaterThanOrEqual(width < 1000 ? 56 : 52);
        expect(d.font).toBeGreaterThanOrEqual(16);
        if (width < 1000) expect(d.width).toBeGreaterThanOrEqual(d.parent - 4);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `docs/pages-${width}-${screen}.png`,
      });
    };
    await inspect("library");
    await page.getByText("詳細条件", { exact: true }).click();
    await inspect("filters");
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await inspect("study");
    const from = page.getByRole("combobox", {
      name: "使用デッキ",
      exact: true,
    });
    {
      await from.scrollIntoViewIfNeeded();
      const option = from
        .locator("..")
        .locator("option")
        .filter({ hasText: "非常に長い" });
      const value = await option.getAttribute("value");
      await chooseSelect(from, value!);
      await expect(from.locator("..").locator("select")).toHaveValue(value!);
      await expect(
        page.locator(".select-value").filter({ hasText: "非常に長い" }),
      ).toBeVisible();
      await inspect("long-selection");
    }
    await page
      .getByLabel("タイトル", { exact: true })
      .fill("公開UI検証用の架空資料");
    await page
      .locator(".tiptap")
      .fill("本文を読み、保存して戻る操作を確認する架空の記録です。");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await page.getByRole("button", { name: "練習", exact: true }).click();
    await page.getByRole("button", { name: "＋ 練習会を登録" }).click();
    await inspect("practice");
    await page.getByRole("button", { name: "環境", exact: true }).click();
    await inspect("environment");
    await page.getByRole("button", { name: "メンバー", exact: true }).click();
    await page
      .getByRole("button", { name: "デモ用の承認待ちアカウントを追加" })
      .click();
    await inspect("members");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
    await inspect("deck");
  });
}
