import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 999, 1000, 1280, 1440, 1920])
  test(`selection review preserves duplicate offsets and retries ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.documents = [
        {
          id: "review-fixture",
          owner: "demo",
          revision: 1,
          title: "選択レビュー",
          kind: "video",
          scope: "private",
          environment_id: s.settings[0].environment_id,
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "😀同じ文章とリンク" }],
              },
              {
                type: "paragraph",
                content: [{ type: "text", text: "😀同じ文章をもう一度" }],
              },
            ],
          },
          plain: "😀同じ文章とリンク\n😀同じ文章をもう一度",
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        },
      ];
      s.threads = [];
      s.comments = [];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await page
      .getByRole("button", { name: "すべての座学を見る", exact: true })
      .click();
    await page.getByRole("button", { name: "読む・コメント" }).click();
    const paragraph = page.locator(".tiptap p").nth(1);
    await paragraph.scrollIntoViewIfNeeded();
    // Real browser pointer selection; no editor commands or synthetic selection state.
    let coords = await paragraph.evaluate((el) => {
      const text = el.firstChild!;
      const r = document.createRange();
      r.setStart(text, 0);
      r.setEnd(text, 7);
      const b = r.getBoundingClientRect();
      return { x: b.left + 1, y: b.top + b.height / 2, right: b.right - 1 };
    });
    await page.mouse.move(coords.x, coords.y);
    await page.mouse.down();
    await page.mouse.move(coords.right, coords.y, { steps: 20 });
    await page.mouse.up();
    const action = page.getByRole("button", {
      name: "選択範囲にコメント",
      exact: true,
    });
    await expect(action).toBeVisible();
    await page.screenshot({
      path: `test-results/selection-action-${width}.png`,
    });
    await page.keyboard.press("Alt+Shift+M");
    await expect(
      page.getByLabel("引用（任意・空欄なら対象全体）"),
    ).not.toHaveValue("");
    await revealControl(
      page.getByRole("button", { name: "コメント入力を取消", exact: true }),
    );
    await page
      .getByRole("button", { name: "コメント入力を取消", exact: true })
      .click();
    await expect(page.getByLabel("引用（任意・空欄なら対象全体）")).toHaveValue(
      "",
    );
    await paragraph.scrollIntoViewIfNeeded();
    coords = await paragraph.evaluate((el) => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      const r = document.createRange();
      r.setStart(el.firstChild!, 0);
      r.setEnd(el.firstChild!, 7);
      const b = r.getBoundingClientRect();
      return { x: b.left + 1, y: b.top + b.height / 2, right: b.right - 1 };
    });
    await page.mouse.move(coords.x, coords.y);
    await page.mouse.down();
    await page.mouse.move(coords.right, coords.y, { steps: 20 });
    await page.mouse.up();
    await expect(action).toBeVisible();
    await action.click();
    const quote = page.getByLabel("引用（任意・空欄なら対象全体）");
    await expect(quote).not.toHaveValue("");
    const text = await quote.inputValue();
    const input = page.getByLabel("コメント", { exact: true });
    const longDraft = "長文😀と改行\n".repeat(300);
    await input.fill(longDraft);
    if (width < 1000) {
      await page.setViewportSize({ width, height: 420 });
      await page
        .getByRole("button", { name: "コメントを投稿", exact: true })
        .scrollIntoViewIfNeeded();
      await expect(
        page.getByRole("button", {
          name: "コメントを投稿",
          exact: true,
        }),
      ).toBeInViewport();
      await page
        .getByRole("button", { name: "本文へ戻る", exact: true })
        .click();
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
      await expect(input).toHaveValue(longDraft);
      await page.setViewportSize({ width, height: 900 });
    }
    await expect(input).toHaveValue(longDraft);
    await input.fill("改行と失敗後も残るコメント");
    await input.press("Enter");
    await input.dispatchEvent("keydown", {
      key: "Enter",
      code: "Enter",
      isComposing: true,
      keyCode: 229,
    });
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).comments.length,
      ),
    ).toBe(0);
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      let count = 0;
      Storage.prototype.setItem = function (k, v) {
        if (k === "pokeca-demo-v1" && ++count === 1)
          throw Error("comment fixture failure");
        return original.call(this, k, v);
      };
    });
    await page
      .getByRole("button", { name: "コメントを投稿", exact: true })
      .click();
    await expect(
      page.getByRole("status", { includeHidden: true }),
    ).toContainText("comment fixture failure");
    await expect(input).toContainText("");
    expect(await input.inputValue()).toContain("改行と失敗後も残るコメント");
    await expect(quote).toHaveValue(text);
    await page
      .getByRole("button", { name: "コメントを投稿", exact: true })
      .click();
    await expect(
      page.getByText("改行と失敗後も残るコメント", { exact: true }),
    ).toBeVisible();
    const anchor = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).threads[0].anchor,
    );
    expect(anchor.from).toBeGreaterThan(8);
    expect(anchor.quote).toBe(text);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).threads.length,
      ),
    ).toBe(1);
    const reply = page.getByRole("textbox", {
      name: "返信",
      exact: true,
      includeHidden: true,
    });
    await revealControl(reply);
    await reply.fill("返信😀");
    await reply.press("Enter");
    await reply.type("次の行");
    await page.getByRole("button", { name: "返信", exact: true }).click();
    await expect(
      page.getByText("返信😀\n次の行", { exact: true }),
    ).toBeVisible();
    await expect(reply).toHaveValue("");
    await page.getByText("スレッドの操作", { exact: true }).click();
    await page.getByRole("button", { name: "解決", exact: true }).click();
    await expect(page.locator(".comment-thread small")).toContainText(
      "解決済み",
    );
    await page.getByRole("button", { name: "再開", exact: true }).click();
    await expect(page.locator(".comment-thread small")).toContainText("未解決");
    await page
      .getByRole("button", { name: "引用箇所へ移動", exact: true })
      .click();
    await expect
      .poll(() => page.evaluate(() => CSS.highlights.has("review-target")))
      .toBe(true);
    await expect(paragraph).toBeInViewport();
    // Click the persisted body highlight to return to and focus its thread.
    await paragraph.click({ position: { x: 16, y: 10 } });
    await expect(page.locator(".comment-thread.active")).toBeFocused();
    await page.screenshot({ path: `test-results/comment-pane-${width}.png` });
    if (width < 1000) {
      await page.goBack();
      await expect(
        page.getByRole("dialog", { name: "座学へのコメント" }),
      ).not.toBeVisible();
      await expect(page.locator("main")).not.toHaveCSS("overflow", "hidden");
    }
    await page.screenshot({
      path: `test-results/selected-review-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await revealControl(
      page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "この座学を編集" })
      .click();
    await page.locator(".tiptap").fill("本文が更新された");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page.getByRole("status", { includeHidden: true })).toHaveText(
      "保存しました",
    );
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await expect(
      page.getByText("対象変更・要確認", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "引用箇所へ移動" }),
    ).toHaveCount(0);
  });
