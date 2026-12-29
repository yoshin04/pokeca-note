import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5199",
  evidence = process.env.POKECA_WORKSPACE_EVIDENCE;
const before = process.env.POKECA_WORKSPACE_PHASE === "before";
test.skip(!evidence, "Explicit offline review evidence directory required");
for (const width of [320, 375, 430, 1440, 1920, 2560])
  test(`authenticated workspace routes use shared width without overflow ${width}`, async ({
    browser,
  }) => {
    test.setTimeout(90000);
    mkdirSync(evidence!, { recursive: true });
    const seed = await browser.newPage();
    await seed.goto(base);
    const ids = await seed.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      return {
        study: s.documents.find((d: { owner: string }) => d.owner === "demo")
          .id,
        practice: s.practices[0].id,
        deck: s.deck_types[0].id,
      };
    });
    await seed.close();
    const routes = {
      studies: "studies",
      myStudies: "my-studies",
      detail: "studies/" + ids.study,
      create: "studies/new",
      edit: "studies/" + ids.study + "/edit",
      practices: "practices",
      practiceDetail: "practices/" + ids.practice,
      practiceNew: "practices/new",
      practiceEdit: "practices/" + ids.practice + "/edit",
      environment: "admin/environments",
      notifications: "notifications",
      decks: "deck-types",
      deckForm: "deck-types/new",
      members: "admin/members",
    };
    const measures = [];
    for (const [name, route] of Object.entries(routes)) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(base + "/#/" + route);
      await expect(page.locator("main")).toHaveAttribute(
        "data-navigation",
        "true",
      );
      await expect(page.locator(".page-content")).toBeVisible();
      await page.evaluate(
        () =>
          new Promise<void>((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
      const m = await page.evaluate(() => {
        const main = document.querySelector("main")!,
          content = document.querySelector(".page-content")!,
          box = (e: Element) => ({
            x: e.getBoundingClientRect().x,
            width: e.getBoundingClientRect().width,
          });
        return {
          main: box(main),
          content: box(content),
          overflow:
            document.documentElement.scrollWidth > innerWidth ||
            main.scrollWidth > main.clientWidth + 1,
        };
      });
      measures.push({ name, route, ...m });
      if (!before) {
        expect(m.overflow, name).toBe(false);
        expect(m.main.width, name).toBe(width >= 1000 ? width - 200 : width);
        expect(m.content.x, name).toBe(width >= 1000 ? 220 : 12);
        expect(m.content.width, name).toBe(
          width >= 1000 ? width - 240 : width - 24,
        );
      }
      await page.locator(".page-content").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${evidence}/${before ? "before" : "after"}-${name}-${width}.png`,
      });
      const last = page
        .locator(".page-content")
        .locator(
          "button:visible,summary:visible,a:visible,input:not([type=hidden]):visible,textarea:visible",
        )
        .last();
      if (await last.count()) {
        await last.scrollIntoViewIfNeeded();
        if (!before && width < 1000) {
          const b = await last.boundingBox(),
            main = await page.locator("main").boundingBox();
          expect(b!.y + b!.height).toBeLessThanOrEqual(
            main!.y + main!.height + 2,
          );
        }
      }
      expect(errors, name).toEqual([]);
      await page.close();
    }
    writeFileSync(
      `${evidence}/${before ? "before" : "after"}-${width}.json`,
      JSON.stringify(measures, null, 2),
    );
  });
