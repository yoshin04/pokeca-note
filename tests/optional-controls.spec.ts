import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 1440])
  test(`closed optional input reveals validation without losing content ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/#/studies/new");
    await page.getByLabel("タイトル", { exact: true }).fill("任意情報の保持");
    await page.locator(".tiptap").fill("本文は保持する");
    const details = page.locator(".study-extra-fields");
    await details.locator(":scope > summary").click();
    const video = page.getByLabel("動画URL（任意）", { exact: true });
    await video.fill("invalid-url");
    await details.locator(":scope > summary").click();
    await page
      .getByRole("button", { name: "下書きとして保存", exact: true })
      .click();
    await expect(details).toHaveAttribute("open", "");
    await expect(video).toBeFocused();
    await expect(video).toHaveValue("invalid-url");
    await expect(page.locator(".tiptap")).toContainText("本文は保持する");
    expect(
      await page.evaluate(
        () =>
          (JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents ?? [])
            .length,
      ),
    ).toBe(0);
    await video.fill("https://example.com/related");
    await details.locator(":scope > summary").click();
    await page
      .getByRole("button", { name: "下書きとして保存", exact: true })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    expect(
      await page.evaluate(
        () =>
          (JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents ?? [])
            .length,
      ),
    ).toBe(1);
  });
