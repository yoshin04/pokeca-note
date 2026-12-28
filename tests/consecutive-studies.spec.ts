import { test, expect } from "@playwright/test";
import { Buffer } from "node:buffer";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
const pixel = {
  name: "first-only.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
    "base64",
  ),
};
for (const width of [320, 375, 1440]) {
  test(`consecutive new studies keep conditions and isolate content ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      state.documents = [];
      state.deck_types = ["used", "opponent"].map((id) => ({
        id,
        name: id,
        family: id,
        icon: "仮",
        owner: null,
        environment_id: state.settings[0].environment_id,
      }));
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    });
    await page.reload();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    const title = page.getByLabel("タイトル", { exact: true });
    const editor = page.locator(".tiptap");
    await page.getByText("続けて座学を書く", { exact: true }).click();
    const next = page.getByRole("button", {
      name: "下書き保存して次を書く",
      exact: true,
    });
    await title.fill("最初の座学");
    await editor.fill("一つ目だけの本文と画像");
    await chooseSelect(page.getByLabel("使用デッキ", { exact: true }), "used");
    await chooseSelect(
      page.getByLabel("相手デッキ", { exact: true }),
      "opponent",
    );
    await chooseSelect(page.getByLabel("種類", { exact: true }), "video");
    await page
      .getByLabel("本文画像（保存前に選択できます）")
      .setInputFiles(pixel);
    await expect(editor.locator("img")).toBeVisible();
    await title.press("Enter");
    await next.dispatchEvent("compositionstart");
    await next.dispatchEvent("keydown", {
      key: "Enter",
      keyCode: 229,
      isComposing: true,
    });
    await next.dispatchEvent("compositionend");
    await expect(title).toHaveValue("最初の座学");
    await next.evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(title).toHaveValue("");
    await expect(title).toBeFocused();
    await expect(editor).toBeEmpty();
    await expect(editor.locator("img")).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText(
      "保存しました。次の座学を書けます。",
    );
    await expect(page.getByRole("status")).toHaveAttribute(
      "data-tone",
      "success",
    );
    await expect(page.locator('select[name="kind"]')).toHaveValue("video");
    await expect(page.locator('input[name="scope"]')).toHaveValue("private");
    const selected = page.locator(".type-picker select");
    await expect(selected.nth(0)).toHaveValue("used");
    await expect(selected.nth(1)).toHaveValue("opponent");
    const first = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
    );
    expect(first).toHaveLength(1);
    expect(first[0].scope).toBe("private");
    expect(first[0].publication_state).toBe("draft");
    expect(JSON.stringify(first[0].body)).toContain('"image"');
    await page.reload();
    await expect(title).toHaveValue("");
    await expect(editor).toBeEmpty();
    await expect(selected.nth(0)).toHaveValue("used");
    await expect(selected.nth(1)).toHaveValue("opponent");
    await title.fill("二つ目の座学");
    await editor.fill("二つ目は別の本文で画像なし");
    await next.click();
    await expect(title).toHaveValue("");
    const docs = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
    );
    expect(docs).toHaveLength(2);
    expect(docs[0]).toEqual(first[0]);
    expect(docs[1].id).not.toBe(docs[0].id);
    expect(docs[1].plain).toBe("二つ目は別の本文で画像なし");
    expect(JSON.stringify(docs[1].body)).not.toContain('"image"');
    expect(docs[1].scope).toBe("private");
    expect(docs[1].practice_id).toBeFalsy();
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await expect(title).toHaveValue("");
    await expect(editor).toBeEmpty();
    await title.fill("本文は空のまま");
    await next.click();
    await expect(page.getByRole("status")).toHaveText(
      "本文を入力してから保存してください。",
    );
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.length,
      ),
    ).toBe(2);
    await page.screenshot({
      path: `test-results/consecutive-study-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
test("failed consecutive save retains content and stable ID for retry", async ({
  page,
}) => {
  await page.goto(base);
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  const title = page.getByLabel("タイトル", { exact: true });
  const editor = page.locator(".tiptap");
  await title.fill("再試行する座学");
  await editor.fill("失敗後も残す本文");
  await page
    .getByLabel("本文画像（保存前に選択できます）")
    .setInputFiles(pixel);
  await expect(editor.locator("img")).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "pokeca-demo-v1" &&
        JSON.parse(value).documents?.some((d: { plain: string }) =>
          d.plain?.includes("失敗後も残す本文"),
        )
      ) {
        Storage.prototype.setItem = original;
        throw Error("fixture final save failure");
      }
      return original.call(this, key, value);
    };
  });
  await page.getByText("続けて座学を書く", { exact: true }).click();
  const next = page.getByRole("button", {
    name: "下書き保存して次を書く",
    exact: true,
  });
  await next.click();
  await expect(page.getByRole("status")).toContainText(
    "fixture final save failure",
  );
  await expect(page.getByRole("status")).toHaveAttribute("data-tone", "error");
  await expect(title).toHaveValue("再試行する座学");
  await expect(editor).toContainText("失敗後も残す本文");
  await expect(editor.locator("img")).toBeVisible();
  const before = await page.evaluate(
    () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
  );
  expect(before).toHaveLength(1);
  await next.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(title).toHaveValue("");
  const after = await page.evaluate(
    () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
  );
  expect(after).toHaveLength(1);
  expect(after[0].id).toBe(before[0].id);
  expect(after[0].plain.trim()).toBe("失敗後も残す本文");
});
