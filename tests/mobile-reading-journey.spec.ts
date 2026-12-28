import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 1280, 1440]) {
  test(`compact reading and comment journey keeps state and controls ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.profiles[0].role = "core";
      s.documents = [
        {
          id: "reading-journey",
          owner: "peer",
          title: "序盤の判断を振り返る長い座学タイトル".repeat(3),
          kind: "video",
          scope: "core",
          published: true,
          revision: 1,
          content_version: 1,
          environment_id: s.settings[0].environment_id,
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "盤面を見て次の動きを考えます。" },
                ],
              },
            ],
          },
          plain: "盤面を見て次の動きを考えます。",
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        },
      ];
      s.threads = [];
      s.comments = [];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await page
      .getByRole("button", { name: /^お知らせを開く/, exact: true })
      .click();
    const notices = page.locator('main[data-page="notifications"]');
    await expect(notices).toBeVisible();
    const sectionStyle = await notices
      .locator("section")
      .first()
      .evaluate((el) => {
        const css = getComputedStyle(el);
        return { padding: css.padding, border: css.borderTopWidth };
      });
    expect(sectionStyle).toEqual({ padding: "12px 0px", border: "0px" });
    await expect(notices.locator("h2").first()).toHaveCSS("font-size", "19px");
    const queue = notices.locator(
      'section[aria-labelledby="lgtm-queue-title"]',
    );
    await expect(queue.locator("article")).toHaveCSS("padding", "12px");
    await expect(queue.locator("article")).toHaveCSS("box-shadow", "none");
    await queue
      .getByRole("button", { name: "座学を開く", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    const pane = page.locator(".comment-pane");
    await expect(
      pane.getByText("開くだけでは確認済みになりません", { exact: false }),
    ).toHaveCount(0);
    await expect(
      pane.getByLabel("引用（任意・空欄なら対象全体）"),
    ).not.toBeVisible();
    const submit = pane.getByRole("button", {
      name: "コメントを投稿",
      exact: true,
    });
    const geometry = await submit.evaluate((el) => {
      const p = el.closest(".comment-pane")!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { bottom: r.bottom - p.top, height: r.height };
    });
    expect(geometry.bottom).toBeLessThan(600);
    expect(geometry.height).toBeGreaterThanOrEqual(44);
    const input = pane.getByLabel("コメント", { exact: true });
    await input.fill("開閉や短い画面でも保持する本文");
    await pane.getByText("文章を引用する（任意）", { exact: true }).click();
    await pane.getByText("文章を引用する（任意）", { exact: true }).click();
    await expect(input).toHaveValue("開閉や短い画面でも保持する本文");
    await page.setViewportSize({ width, height: 420 });
    await input.focus();
    await expect(input).toBeFocused();
    await submit.click();
    await expect(
      pane.getByText("開閉や短い画面でも保持する本文", { exact: true }),
    ).toBeVisible();
    const reply = pane.locator(".reply-disclosure");
    await expect(reply.getByLabel("返信", { exact: true })).not.toBeVisible();
    await reply.locator("summary").click();
    await reply.getByLabel("返信", { exact: true }).fill("返信の保持");
    await reply.locator("summary").click();
    await reply.locator("summary").click();
    await expect(reply.getByLabel("返信", { exact: true })).toHaveValue(
      "返信の保持",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/mobile-reading-${width}.png`,
      fullPage: true,
    });
  });
}
