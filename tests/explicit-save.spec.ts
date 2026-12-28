import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { Buffer } from "node:buffer";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
const pixel = {
  name: "fixture.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
    "base64",
  ),
};
for (const width of [320, 375, 1440]) {
  test(`explicit saves, IME, draft recovery and first-save attachments ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    const title = page.getByLabel("タイトル", { exact: true });
    await title.fill("入力操作の検証");
    await title.press("Enter");
    for (const event of [
      { key: "Enter", code: "Enter", keyCode: 13, isComposing: true },
      { key: "Enter", code: "Enter", keyCode: 229, isComposing: false },
    ]) {
      await title.dispatchEvent("compositionstart");
      await title.dispatchEvent("keydown", event);
      await title.dispatchEvent("compositionend");
    }
    await expect(page.locator("[data-study-form]")).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents ?? [],
      ),
    ).toHaveLength(0);
    const editor = page.locator(".tiptap");
    await editor.fill("最初の行");
    await editor.press("End");
    await editor.press("Enter");
    await page.keyboard.insertText("次のターンの判断を比較する");
    await expect(editor).toContainText("次のターンの判断を比較する");
    const heading = page.getByRole("button", { name: "見出し", exact: true });
    await heading.click();
    await expect(heading).toHaveAttribute("aria-pressed", "true");
    await heading.click();
    await expect(heading).toHaveAttribute("aria-pressed", "false");
    await page
      .getByLabel("本文画像（保存前に選択できます）")
      .setInputFiles(pixel);
    await expect(editor.locator("img")).toBeVisible();
    await page.getByRole("button", { name: "この画像を本文から除く" }).click();
    await expect(editor.locator("img")).toHaveCount(0);
    await page
      .getByLabel("本文画像（保存前に選択できます）")
      .setInputFiles(pixel);
    await expect(editor.locator("img")).toBeVisible();
    await page.screenshot({
      path: `test-results/explicit-save-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.reload();
    await expect(title).toHaveValue("入力操作の検証");
    await expect(editor).toContainText("次のターンの判断を比較する");
    await expect(editor.locator("img")).toBeVisible();
    // Two native activations in one event-loop turn exercise the synchronous lock.
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await expect(page.getByRole("status")).toHaveAttribute(
      "data-tone",
      "success",
    );
    const saved = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
    );
    expect(saved).toHaveLength(1);
    expect(saved[0].plain).toContain("最初の行\n次のターンの判断を比較する");
    await revealControl(
      page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "この座学を編集" })
      .click();
    await expect(
      page.getByRole("button", { name: "下書き保存して次を書く", exact: true }),
    ).toHaveCount(0);
    await expect(editor.locator("img")).toBeVisible();
    await title.fill("既存IDの更新");
    await title.press("Enter");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await expect(page.getByRole("status")).toHaveAttribute(
      "data-tone",
      "success",
    );
    await expect(
      page.getByRole("heading", { name: "既存IDの更新", exact: true }),
    ).toBeVisible();
    const edited = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
    );
    expect(edited).toHaveLength(1);
    expect(edited[0].id).toBe(saved[0].id);
    expect(edited[0].title).toBe("既存IDの更新");
  });
}
test("failed final save retains draft and stable creation identity for retry", async ({
  page,
}) => {
  await page.goto(base);
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("失敗後の再試行");
  await page.locator(".tiptap").fill("失敗しても本文を保持");
  await page
    .getByLabel("本文画像（保存前に選択できます）")
    .setInputFiles(pixel);
  await expect(page.locator(".tiptap img")).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "pokeca-demo-v1" &&
        JSON.parse(value).documents?.some((d: { plain: string }) =>
          d.plain?.includes("失敗しても本文を保持"),
        )
      ) {
        Storage.prototype.setItem = original;
        throw Error("保存通信の失敗を再現");
      }
      return original.call(this, key, value);
    };
  });
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存通信の失敗を再現");
  await expect(page.getByRole("status")).toHaveAttribute("data-tone", "error");
  await expect(page.getByLabel("タイトル", { exact: true })).toHaveValue(
    "失敗後の再試行",
  );
  await expect(page.locator(".tiptap img")).toBeVisible();
  const first = await page.evaluate(
    () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
  );
  expect(first).toHaveLength(1);
  expect(first[0].scope).toBe("private");
  expect(first[0].published).toBe(false);
  expect(first[0].publication_state).toBe("draft");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "自分の座学", exact: true }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "すべての座学を見る", exact: true })
    .click();
  await page
    .getByRole("button", { name: "読む・コメント", exact: true })
    .click();
  await revealControl(
    page.getByRole("button", {
      includeHidden: true,
      name: "この座学を編集",
      exact: true,
    }),
  );
  await page
    .getByRole("button", {
      includeHidden: true,
      name: "この座学を編集",
      exact: true,
    })
    .click();
  await expect(page.locator(".tiptap")).toContainText("失敗しても本文を保持");
  await expect(page.locator(".tiptap img")).toBeVisible();
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await expect(page.getByRole("status")).toHaveAttribute(
    "data-tone",
    "success",
  );
  const retried = await page.evaluate(
    () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
  );
  expect(retried).toHaveLength(1);
  expect(retried[0].id).toBe(first[0].id);
  expect(retried[0].plain).toContain("失敗しても本文を保持");
});

test("browser IME composition and key 229 never activate save", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base);
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  const title = page.getByLabel("タイトル", { exact: true });
  await title.focus();
  const ime = await page.context().newCDPSession(page);
  await ime.send("Input.imeSetComposition", {
    text: "にほんご",
    selectionStart: 4,
    selectionEnd: 4,
  });
  await ime.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 229,
  });
  await ime.send("Input.insertText", { text: "日本語の考察" });
  await expect(title).toHaveValue("日本語の考察");
  await title.press("Enter");
  await expect(page.locator("[data-study-form]")).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents ?? [],
    ),
  ).toHaveLength(0);
  await ime.detach();
});
