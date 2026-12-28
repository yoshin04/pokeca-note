import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 1440]) {
  test(`single deck picker retains search, clear, cancel and save ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      state.deck_types[0].family = state.deck_types[0].name =
        "長い架空デッキ名・ドラパルトとヨノワールの検証用デッキ";
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    });
    await page.reload();
    await page
      .getByRole("button", { name: "＋ 座学を書く", exact: true })
      .click();
    await expect(
      page.getByLabel("使用デッキを検索", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("画像を見て種類を選ぶ", { exact: true }),
    ).toHaveCount(0);
    const picker = page.getByRole("combobox", {
      name: "使用デッキ",
      exact: true,
    });
    const opponent = page.getByRole("combobox", {
      name: "相手デッキ",
      exact: true,
    });
    await picker.click();
    let dialog = page.getByRole("dialog");
    const choices = dialog.getByRole("option");
    const all = await choices.count();
    expect(all).toBeGreaterThan(2);
    const option = choices.filter({ hasNotText: "未指定" }).first();
    const chosen = await option.getAttribute("data-value");
    const chosenName = (await option.innerText()).trim();
    await expect(option.locator(".deck-display")).toHaveCount(1);
    const search = dialog.getByRole("searchbox");
    await search.fill(chosenName.split("\n").filter(Boolean).at(-1)!);
    await search.dispatchEvent("compositionstart");
    await search.press("Enter");
    await expect(dialog).toBeVisible();
    await search.dispatchEvent("compositionend");
    await search.press("Enter");
    await expect(dialog).toBeVisible();
    await search.fill("");
    await dialog
      .getByRole("option")
      .filter({ hasNotText: "未指定" })
      .first()
      .click();
    await expect(dialog).not.toBeVisible();
    await expect(picker).toBeFocused();
    await expect(opponent).toContainText("未指定");
    await picker.click();
    dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("option")).toHaveCount(all);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(picker).toBeFocused();
    await picker.click();
    await page.getByRole("button", { name: "選択を閉じる" }).click();
    await expect(picker).toBeFocused();
    await page
      .getByLabel("タイトル", { exact: true })
      .fill("入口を整理した座学");
    await page.locator(".tiptap").fill("選択した使用デッキを保持");
    await picker.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/tmp/pokeca-item147-after-${width}.png` });
    await page.getByRole("button", { name: "保存する", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "入口を整理した座学", exact: true }),
    ).toBeVisible();
    const stored = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents[0],
    );
    expect(stored.metadata.used_type.id).toBe(chosen);
    await page
      .getByRole("button", { name: "この座学を編集", includeHidden: true })
      .evaluate((el: HTMLButtonElement) => {
        el.closest("details")?.setAttribute("open", "");
      });
    await page
      .getByRole("button", { name: "この座学を編集", includeHidden: true })
      .click();
    await picker.click();
    await page
      .getByRole("dialog")
      .getByRole("option", { name: "未指定", exact: true })
      .click();
    await expect(picker).toContainText("未指定");
    await page.getByRole("button", { name: "保存する", exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents[0]
              .metadata.used_type,
        ),
      )
      .toBe(null);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
  });
}
