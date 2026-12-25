import { test, expect } from "@playwright/test";
test("stored text is escaped and dangerous link protocol is rejected", async ({
  page,
}) => {
  await page.goto(process.env.POKECA_UI_URL || "http://127.0.0.1:5187");
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    const text = '<img src=x onerror="window.pokecaXss=1">';
    s.documents = [
      {
        id: "render-fixture",
        owner: "demo",
        revision: 1,
        title: "Rendering fixture",
        kind: "video",
        scope: "private",
        environment_id: s.settings[0].environment_id,
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text },
                {
                  type: "text",
                  text: "危険リンク",
                  marks: [
                    {
                      type: "link",
                      attrs: { href: "javascript:window.pokecaXss=1" },
                    },
                  ],
                },
              ],
            },
          ],
        },
        plain: text + "危険リンク",
        metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
      },
    ];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page.reload();
  await page
    .getByRole("button", { name: "すべての座学を見る", exact: true })
    .click();
  await page.getByRole("button", { name: "読む・コメント" }).click();
  await expect(page.locator(".tiptap")).toContainText(
    '<img src=x onerror="window.pokecaXss=1">',
  );
  await expect(page.locator(".tiptap img")).toHaveCount(0);
  await expect(page.locator('.tiptap a[href^="javascript:"]')).toHaveCount(0);
  expect(await page.evaluate(() => "pokecaXss" in window)).toBe(false);
});
