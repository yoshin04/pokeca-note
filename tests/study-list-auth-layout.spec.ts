import { test, expect } from "@playwright/test";
const base = process.env.POKECA_AUTH_LAYOUT_URL || "http://127.0.0.1:5200";
test.skip(
  !process.env.POKECA_LAYOUT_SERVER && !process.env.POKECA_AUTH_LAYOUT_URL,
  "Explicit unauthenticated fixture server required",
);
for (const width of [320, 1920, 2560])
  test(`unauthenticated list routes retain navigation-free shell ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("https://abcdefghijklmnopqrst.supabase.co/**", (route) =>
      route.fulfill({ json: { external: { google: true } } }),
    );
    let baseline: { x: number; width: number } | undefined;
    for (const route of ["studies", "my-studies", "notifications", "studies"]) {
      await page.goto(base + "/#/" + route);
      await expect(page.locator("main")).toHaveAttribute(
        "data-navigation",
        "false",
      );
      await expect(
        page.getByRole("heading", {
          name: "Googleでチームにログイン",
          exact: true,
        }),
      ).toBeVisible();
      const box = await page.locator("main").boundingBox();
      expect(box).not.toBeNull();
      if (!baseline) baseline = box!;
      else {
        expect(box!.x).toBeCloseTo(baseline.x, 1);
        expect(box!.width).toBeCloseTo(baseline.width, 1);
      }
      expect(box!.width).toBeLessThanOrEqual(width < 1000 ? width : 760);
      expect(Math.abs(box!.x + box!.width / 2 - width / 2)).toBeLessThanOrEqual(
        1,
      );
    }
  });
