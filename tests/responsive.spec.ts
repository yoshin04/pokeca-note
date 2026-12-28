// Existing cross-screen flows explicitly discard unsaved form edits when navigating.
import { test, expect } from "@playwright/test";
test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept());
});
for (const width of [320, 375, 390, 430, 1440])
  test(`primary responsive screens ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("http://127.0.0.1:5173");
    const inspect = async (name: string) => {
      await expect(page.locator("nav")).toBeVisible();
      if (width < 1000) {
        const main = await page.locator("main").boundingBox(),
          nav = await page.locator("nav").boundingBox();
        expect(main!.y + main!.height).toBeLessThanOrEqual(nav!.y);
      }

      const failures = await page.evaluate(() => {
        const errors: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth)
          errors.push(`page overflow ${document.documentElement.scrollWidth}`);
        for (const el of document.querySelectorAll(
          "button,input:not([type=checkbox]),select,textarea",
        )) {
          const e = el as HTMLElement,
            r = e.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (r.width < 43 || r.height < 43)
            errors.push(
              `${e.textContent?.slice(0, 30) || e.tagName} ${r.width}x${r.height}`,
            );
          if (r.right > innerWidth + 1 || r.left < -1)
            errors.push(`offscreen ${e.textContent?.slice(0, 30)}`);
          if (e.scrollWidth > e.clientWidth + 2 && e.tagName === "BUTTON")
            errors.push(`button clips ${e.textContent}`);
        }
        return errors;
      });
      expect(failures).toEqual([]);
      await page.locator("main").evaluate((e) => {
        e.scrollTop = 0;
      });
      await page.screenshot({
        path: `docs/responsive-${width}-${name}.png`,
        fullPage: true,
      });
      if (width < 1000) {
        await page.locator("main").evaluate((e) => {
          e.scrollTop = e.scrollHeight;
        });
        await page.screenshot({
          path: `docs/responsive-${width}-${name}-end.png`,
        });
      }
    };
    await inspect("dictionary");
    await page.getByText("詳細条件", { exact: true }).click();
    await inspect("filters");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await inspect("types");
    await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
    await inspect("type-form");
    await page.getByLabel("日本語名でポケモンを検索").fill("ラ");
    await inspect("pokemon-search");
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await inspect("editor");
    await page
      .getByLabel("タイトル", { exact: true })
      .fill("スマホレビュー確認");
    await page
      .locator(".tiptap")
      .fill("保存してレビューと共有の配置を確認する本文");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await inspect("review");
    await page.getByRole("button", { name: "練習", exact: true }).click();
    await inspect("practice");
    await page.getByRole("button", { name: "＋ 練習会を登録" }).click();
    await inspect("practice-form");
    await page.getByRole("button", { name: "環境", exact: true }).click();
    await inspect("environment");
    await page.getByRole("button", { name: "メンバー", exact: true }).click();
    await page
      .getByRole("button", { name: "デモ用の承認待ちアカウントを追加" })
      .click();
    await inspect("members");
    await page
      .getByRole("button", { name: "失効可能な招待リンクを作成" })
      .click();
    await inspect("invites");
  });
for (const width of [320, 375, 390, 430, 1440])
  test(`deck geometry and failure ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/__pokemon/sprites/477.png", (r) => r.abort());
    await page.goto("http://127.0.0.1:5173");
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.deck_types.push({
        id: "long-test",
        owner: "demo",
        family: "長い系統の名前",
        name: "とても長いデッキ種類の名前でも配置と操作を維持する確認用の型",
        variant: "確認用",
        icon: "仮",
        representative_pokemon: [],
      });
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    const cards = page.locator(".type-grid article");
    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded();
      for (const img of await card.locator("img").all()) {
        await img.scrollIntoViewIfNeeded();
        await expect
          .poll(() => img.evaluate((e) => (e as HTMLImageElement).complete))
          .toBe(true);
      }
    }
    const boxes = await cards.evaluateAll((nodes) =>
      nodes.map((n) => {
        const display = n
            .querySelector(".deck-display")!
            .getBoundingClientRect(),
          text = n.querySelector(".deck-description")!.getBoundingClientRect(),
          icon = n.querySelector(".pokemon-icon")!.getBoundingClientRect();
        return { offset: text.x - display.x, icon: icon.width };
      }),
    );
    expect(new Set(boxes.map((b) => b.offset)).size).toBe(1);
    expect(new Set(boxes.map((b) => b.icon)).size).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `docs/deck-layout-${width}.png`,
      fullPage: true,
    });
  });
test("short mobile viewport keeps focused editor and save above navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 420 });
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("短い表示領域");
  await page.locator(".tiptap").fill("入力領域をスクロールして保存");
  const save = page.getByRole("button", {
    name: /^(?:下書きとして保存|変更を保存)$/,
    exact: true,
  });
  await save.scrollIntoViewIfNeeded();
  const box = await save.boundingBox(),
    nav = await page.locator("nav").boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(nav!.y);
  await save.click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await page.screenshot({ path: "docs/mobile-short-viewport.png" });
});
