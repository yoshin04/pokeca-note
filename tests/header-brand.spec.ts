import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 768, 1440]) {
  test(`brand visual scale and header controls ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    const header = page.locator(".app-header");
    const brand = header.locator(":scope > strong");
    await expect(brand).toHaveText("ポケカノート");
    const dimensions = await header.evaluate((header) => {
      const box = (selector: string) =>
        header.querySelector(selector)!.getBoundingClientRect().toJSON();
      return {
        header: header.getBoundingClientRect().toJSON(),
        brand: box(":scope > strong"),
        icon: box(".brand-mark"),
        name: box(".brand-name"),
        bell: box(".notification-shortcut"),
        account: box(".account-trigger"),
        lineHeight: getComputedStyle(header.querySelector("strong")!)
          .lineHeight,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(dimensions.icon.width).toBe(width <= 600 ? 18 : 20);
    expect(dimensions.icon.height).toBe(dimensions.icon.width);
    expect(dimensions.lineHeight).toBe("24px");
    expect(
      Math.abs(
        dimensions.icon.y +
          dimensions.icon.height / 2 -
          dimensions.name.y -
          dimensions.name.height / 2,
      ),
    ).toBeLessThan(1);
    expect(
      Math.abs(
        dimensions.brand.y +
          dimensions.brand.height / 2 -
          dimensions.bell.y -
          dimensions.bell.height / 2,
      ),
    ).toBeLessThan(1);
    expect(
      Math.abs(
        dimensions.brand.y +
          dimensions.brand.height / 2 -
          dimensions.account.y -
          dimensions.account.height / 2,
      ),
    ).toBeLessThan(1);
    expect(dimensions.bell.width).toBeGreaterThanOrEqual(48);
    expect(dimensions.account.width).toBeGreaterThanOrEqual(44);
    expect(dimensions.bell.x - dimensions.brand.right).toBeGreaterThanOrEqual(
      4,
    );
    expect(dimensions.account.x - dimensions.bell.right).toBeGreaterThanOrEqual(
      4,
    );
    expect(dimensions.header.height).toBe(width <= 999 ? 64 : 68);
    expect(dimensions.overflow).toBe(false);
    if (width <= 600) expect(dimensions.brand.width).toBeLessThanOrEqual(140);
    await header.screenshot({ path: `/tmp/pokeca-item149-after-${width}.png` });
    await page.getByRole("button", { name: /お知らせを開く/ }).click();
    await expect(page.locator("main")).toHaveAttribute(
      "data-page",
      "notifications",
    );
    await page.getByRole("button", { name: "プロフィールメニュー" }).click();
    await expect(
      page.getByRole("region", { name: "アカウント操作" }),
    ).toBeVisible();
  });
}
