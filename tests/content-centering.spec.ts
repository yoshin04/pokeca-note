import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
const phase = process.env.POKECA_LAYOUT_PHASE || "after";
const evidence = process.env.POKECA_LAYOUT_EVIDENCE;
const routes = [
  "studies",
  "studies/review-demo-own",
  "studies/review-demo-own/edit",
  "notifications",
  "practices",
  "practices/new",
  "deck-types",
  "deck-types/new",
];
for (const width of [320, 375, 430, 999, 1000, 1280, 1440, 1920]) {
  test(`shared shell and page containers align without narrowing mobile ${width}`, async ({
    page,
  }) => {
    test.skip(
      !evidence,
      "Explicit fictional preview and screenshot evidence directory required",
    );
    mkdirSync(evidence!, { recursive: true });
    const measurements = [];
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(base + "/#/" + route);
      await expect(page.locator("main[data-navigation=true]")).toBeVisible();
      await expect(page.locator(".app-header")).toBeVisible();
      await expect(page.locator("h1").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const record = await page.evaluate(() => {
        const main = document.querySelector("main")!,
          content = document.querySelector(".page-content"),
          nav = document.querySelector("nav")!,
          heading = document.querySelector("h1")!;
        const rect = (e: Element) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        const css = getComputedStyle(main);
        return {
          main: rect(main),
          content: content ? rect(content) : null,
          nav: rect(nav),
          heading: rect(heading),
          padding: css.padding,
          textAlign: getComputedStyle(content ?? main).textAlign,
          overflow:
            document.documentElement.scrollWidth > innerWidth ||
            main.scrollWidth > main.clientWidth + 1,
        };
      });
      expect(record.overflow).toBe(false);
      if (phase === "after" && width >= 1000) {
        const center = (width + 200) / 2;
        expect(
          Math.abs(record.main.x + record.main.width / 2 - center),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(record.content!.x + record.content!.width / 2 - center),
        ).toBeLessThanOrEqual(1);
        if (route !== "studies")
          expect(record.main.width).toBeLessThanOrEqual(1280);
        else expect(record.main.width).toBe(width - 200);
        expect(record.content!.width).toBeGreaterThanOrEqual(
          Math.min(width - 272, 900),
        );
        expect(["left", "start"]).toContain(record.textAlign);
        if (route === "studies/review-demo-own") {
          const body = await page.locator(".study-reading-body").boundingBox(),
            review = await page.locator(".comment-pane").boundingBox();
          expect(body!.x + body!.width).toBeLessThan(review!.x);
          expect(review!.width).toBeGreaterThanOrEqual(300);
        }
      }
      if (phase === "after" && width >= 1200 && route.endsWith("/edit")) {
        const meta = await page.locator(".study-meta").boundingBox(),
          body = await page.locator(".study-body").boundingBox();
        expect(Math.abs(meta!.y - body!.y)).toBeLessThanOrEqual(1);
        expect(meta!.x + meta!.width).toBeLessThan(body!.x);
        const state = await page
          .locator("fieldset > .study-visibility")
          .boundingBox();
        expect(state!.y + state!.height).toBeLessThan(meta!.y);
      }
      const key = route.replaceAll("/", "-");
      const beforePath = `${evidence}/before-${width}.json`;
      if (phase === "after" && width < 1000 && existsSync(beforePath)) {
        const prior = JSON.parse(readFileSync(beforePath, "utf8")).find(
          (r: { route: string }) => r.route === route,
        );
        expect(record.main).toEqual(prior.main);
        expect(record.nav).toEqual(prior.nav);
        expect(record.heading).toEqual(prior.heading);
      }
      await page
        .getByRole("navigation")
        .getByRole("button")
        .first()
        .waitFor({ state: "visible" });
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.screenshot({
        path: `${evidence}/${phase}-${width}-${key}.png`,
      });
      measurements.push({ route, ...record });
    }
    await page.goto(base + "/#/studies");
    await page
      .getByRole("button", { name: "すべての座学を見る", exact: true })
      .click();
    const grid = page.locator(".document-grid");
    await expect(grid).toBeVisible();
    if (phase === "after") {
      const columns = await grid.evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      );
      expect(columns).toBe(1);
    }
    await page.screenshot({
      path: `${evidence}/${phase}-${width}-study-results.png`,
    });
    const navigation = page.getByRole("navigation", {
      name: "メインナビゲーション",
    });
    await navigation.getByRole("button", { name: "練習", exact: true }).click();
    await expect(page.locator('main[data-page="practices"]')).toBeVisible();
    expect(
      (await navigation.getByRole("button").first().boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    await page
      .getByRole("button", { name: "プロフィールメニュー", exact: true })
      .click();
    const panel = page.locator(".account-panel");
    await expect(panel).toBeVisible();
    const menu = await panel.boundingBox();
    expect(menu!.x).toBeGreaterThanOrEqual(0);
    expect(menu!.x + menu!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(panel).not.toBeVisible();
    writeFileSync(
      `${evidence}/${phase}-${width}.json`,
      JSON.stringify(measurements, null, 2),
    );
  });
}
