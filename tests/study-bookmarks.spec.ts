import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`standalone bookmarks preserve body, inline links and review offsets ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    const url =
      "https://example.invalid/" +
      "long-path/".repeat(20) +
      "?token=private#chapter";
    const body = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "😀カード前の本文" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: url,
              marks: [{ type: "link", attrs: { href: url } }],
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "文章内の" },
            {
              type: "text",
              text: "参考リンク",
              marks: [
                {
                  type: "link",
                  attrs: { href: "https://example.invalid/inline" },
                },
              ],
            },
            { type: "text", text: "はそのままです" },
          ],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "javascript:alert(1)" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "https://user:secret@example.invalid" },
          ],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "😀カード後の本文" }],
        },
      ],
    };
    let externalRequests = 0;
    await page.route("https://example.invalid/**", (route) => {
      externalRequests++;
      return route.abort();
    });
    await page.evaluate((body) => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      state.documents = [
        {
          id: "bookmark-fixture",
          owner: "demo",
          title: "URL表示検証",
          kind: "video",
          scope: "core",
          published: true,
          revision: 1,
          body,
          plain: body.content
            .map((p) => p.content.map((n) => n.text).join(""))
            .join("\n"),
          environment_id: state.settings[0].environment_id,
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    }, body);
    await page.goto(base + "/#/studies/bookmark-fixture");
    await page.reload();
    const card = page.locator(".bookmark-card");
    await expect(card).toHaveCount(1);
    await expect(
      card.getByRole("link", { name: "example.invalidを開く", exact: true }),
    ).toHaveAttribute("href", url);
    await expect(card.locator(".bookmark-url")).toHaveText(url);
    await expect(
      card.getByRole("link", { name: "example.invalidを開く", exact: true }),
    ).toHaveAttribute("rel", "noopener noreferrer");
    await expect(
      page.getByRole("link", { name: "参考リンク", exact: true }),
    ).toHaveAttribute("href", "https://example.invalid/inline");
    await expect(page.locator('.tiptap a[href^="javascript:"]')).toHaveCount(0);
    expect(externalRequests).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/bookmark-${width}.png` });
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents[0].body,
      ),
    ).toEqual(body);
    const paragraph = page
      .locator(".tiptap p")
      .filter({ hasText: "😀カード後の本文" });
    await paragraph.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await page
      .getByRole("button", { name: "選択範囲にコメント", exact: true })
      .click();
    await page
      .getByLabel("コメント", { exact: true })
      .fill("カード後へのレビュー");
    await page
      .getByRole("button", { name: "全体 / 選択文章へ投稿", exact: true })
      .click();
    await expect(
      page.getByText("カード後へのレビュー", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "引用箇所へ移動", exact: true })
      .click();
    await expect(paragraph).toBeInViewport();
    const anchor = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).threads[0].anchor,
    );
    expect(anchor.quote).toBe("😀カード後の本文");
    expect(Array.from(anchor.text).slice(anchor.from, anchor.to).join("")).toBe(
      anchor.quote,
    );
  });
