import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
const before = process.env.POKECA_LIST_PHASE === "before";
const evidence = process.env.POKECA_LIST_EVIDENCE;
for (const width of [320, 375, 430, 1280, 1440, 1920, 2560])
  test(`study lists remain vertical and use desktop remainder ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const own = s.documents.find(
        (d: { owner: string }) => d.owner === "demo",
      );
      const type = (i: number) => ({
        ...s.deck_types[i],
        name: "長いデッキ名".repeat(8),
        family: "長い系統名".repeat(6),
        variant: "長い型の名前".repeat(6),
      });
      s.documents = Array.from({ length: 20 }, (_, i) => ({
        ...own,
        id: `layout-${i}`,
        owner: "demo",
        snapshot: false,
        published: true,
        publication_state: "published",
        scope: "core",
        title:
          i === 1
            ? "VeryLongUnbrokenTitle".repeat(12)
            : `座学${i + 1} ` + "長い日本語タイトル".repeat(8),
        plain: "本文の抜粋".repeat(80),
        metadata: {
          ...own.metadata,
          used_type: type(0),
          opponent_type: type(1),
        },
      }));
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    const measures = [];
    for (const route of ["studies", "my-studies"]) {
      await page.goto(base + "/#/" + route);
      const all = page.getByRole("button", {
        name: "すべての座学を見る",
        exact: true,
      });
      if (await all.isVisible()) await all.click();
      const cards = page.locator(".document-grid > article");
      await expect(cards).toHaveCount(20);
      const m = await page.evaluate(() => {
        const main = document.querySelector("main")!,
          content = document.querySelector(".page-content")!,
          nav = document.querySelector("nav")!,
          grid = document.querySelector(".document-grid")!;
        const rect = (x: Element) => {
          const r = x.getBoundingClientRect();
          return { x: r.x, width: r.width, y: r.y, height: r.height };
        };
        return {
          main: rect(main),
          content: rect(content),
          nav: rect(nav),
          grid: rect(grid),
          columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
          overflow: document.documentElement.scrollWidth > innerWidth,
          viewport: document.documentElement.clientWidth,
          cards: [...grid.children].map(rect),
        };
      });
      measures.push({ route, ...m });
      if (!before) {
        expect(m.columns).toBe(1);
        expect(m.overflow).toBe(false);
        for (let i = 1; i < m.cards.length; i++) {
          expect(m.cards[i].x).toBe(m.cards[0].x);
          expect(m.cards[i].y).toBeGreaterThanOrEqual(
            m.cards[i - 1].y + m.cards[i - 1].height,
          );
        }
        if (width >= 1000) {
          expect(m.main.width).toBe(m.viewport - 200);
          expect(m.grid.width).toBeGreaterThan(m.viewport - 280);
          expect(m.content.x - m.nav.x - m.nav.width).toBeGreaterThanOrEqual(
            20,
          );
          expect(m.content.x - m.nav.x - m.nav.width).toBeLessThanOrEqual(32);
        }
      }
      if (evidence) {
        mkdirSync(evidence, { recursive: true });
        await cards.first().scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `${evidence}/${before ? "before" : "after"}-${width}-${route}.png`,
        });
      }
      await cards
        .first()
        .locator("summary")
        .filter({ hasText: "座学の操作" })
        .click();
      await cards
        .first()
        .getByRole("button", { name: "この座学を削除", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("座学1");
      await dialog
        .getByRole("button", { name: "キャンセル", exact: true })
        .click();
      await expect(dialog).not.toBeVisible();
      await cards
        .first()
        .getByRole("button", { name: "読む・コメント", exact: true })
        .click();
      await expect(
        page.locator('main[data-page="study-detail"]'),
      ).toBeVisible();
      await page.goBack();
      await expect(cards).toHaveCount(20);
    }
    await page
      .getByLabel("キーワード・タグ", { exact: true })
      .fill("存在しない検索条件_xyz");
    await expect(page.locator(".document-grid > article")).toHaveCount(0);
    await expect(
      page.getByText("条件に合う座学はありません。", { exact: true }),
    ).toBeVisible();
    if (evidence)
      writeFileSync(
        `${evidence}/${before ? "before" : "after"}-${width}.json`,
        JSON.stringify(measures, null, 2),
      );
  });
