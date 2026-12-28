import { revealControl } from "./reveal-control";
import { expect, test } from "@playwright/test";
import process from "node:process";
test.skip(!process.env.POKECA_UI_URL, "Set POKECA_UI_URL to the isolated demo");
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5193";
const longName =
  "検証用のとても長いデッキ種類名を最後まで読んで選択できることを確認";
test.beforeEach(({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
});
for (const width of [320, 375, 393, 430])
  test(`opened mobile choices and saved values ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/__pokemon/catalog", (route) =>
      route.fulfill({
        json: [
          { id: 887, name: "ドラパルト" },
          { id: 477, name: "ヨノワール" },
          { id: 1021, name: "タケルライコ" },
        ],
      }),
    );
    await page.goto(base);
    const format = page.getByRole("combobox", {
      name: "形式で絞り込み",
      exact: true,
    });
    await format.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toHaveAccessibleName("形式で絞り込みを選択");
    await expect(
      sheet.getByRole("option", { name: "スタンダード", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    const inspect = async (name: string) => {
      const rows = await sheet.getByRole("option").evaluateAll((elements) =>
        elements.map((element) => ({
          height: element.getBoundingClientRect().height,
          font: parseFloat(getComputedStyle(element).fontSize),
          right: element.getBoundingClientRect().right,
        })),
      );
      for (const row of rows) {
        expect(row.height).toBeGreaterThanOrEqual(56);
        expect(row.font).toBeGreaterThanOrEqual(17);
        expect(row.right).toBeLessThanOrEqual(width);
      }
      const box = (await sheet.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(901);
      await page.screenshot({
        path: `docs/selection-sheet-${width}-${name}.png`,
      });
    };
    await inspect("format");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(format).toContainText("エクストラ");
    await expect(format).toBeFocused();
    await format.click();
    await sheet
      .getByRole("button", { name: "キャンセル", exact: true })
      .click();
    await expect(format).toContainText("エクストラ");
    await format.click();
    await page.keyboard.press("Escape");
    await expect(format).toBeFocused();
    await format.click();
    await page.mouse.click(4, 4);
    await expect(sheet).toHaveCount(0);
    await format.click();
    await page
      .getByRole("option", { name: "スタンダード", exact: true })
      .click();
    await page.evaluate((name) => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      for (let index = 0; index < 60; index++)
        state.deck_types.push({
          ...state.deck_types[0],
          id: `fixture-type-${index}`,
          name: index === 59 ? name : `検索候補${index}`,
          variant: `型${index}`,
        });
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    }, longName);
    await page.reload();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    const used = page.getByRole("combobox", {
      name: "使用デッキ",
      exact: true,
    });
    await used.click();
    const list = sheet.getByRole("listbox");
    expect(
      await list.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true);
    await list.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await inspect("deck-scroll");
    await sheet.getByRole("searchbox", { name: "候補を検索" }).fill("最後まで");
    await expect(sheet.getByRole("option")).toHaveCount(1);
    await inspect("deck-search");
    await page.setViewportSize({ width, height: 420 });
    await expect(sheet.getByRole("searchbox")).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "キャンセル", exact: true }),
    ).toBeVisible();
    const shortBox = (await sheet.boundingBox())!;
    expect(shortBox.y + shortBox.height).toBeLessThanOrEqual(421);
    await page.screenshot({
      path: `docs/selection-sheet-${width}-short-viewport.png`,
    });
    await page.setViewportSize({ width, height: 900 });
    await sheet.getByRole("option").click();
    await expect(used).toContainText(longName);
    await used.click();
    await expect(
      sheet.getByRole("option", { selected: true }),
    ).toHaveAccessibleName(new RegExp(longName));
    await page.keyboard.press("Escape");
    const opponent = page.getByRole("combobox", {
      name: "相手デッキ",
      exact: true,
    });
    await opponent.click();
    await sheet.getByRole("searchbox").fill("ボムドラパ");
    await sheet.getByRole("option").click();
    await page
      .getByLabel("タイトル", { exact: true })
      .fill("候補パネルの保存検証");
    await page.locator(".tiptap").fill("選択値と再編集を検証する架空の本文。");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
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
    await expect(used).toContainText(longName);
    await page.getByRole("button", { name: "環境", exact: true }).click();
    await page.getByRole("combobox", { name: "形式", exact: true }).click();
    await inspect("environment");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "メンバー", exact: true }).click();
    await page
      .getByRole("combobox", { name: "招待する役割", exact: true })
      .click();
    await inspect("role");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
    await page
      .getByRole("button", { name: "メインポケモンを選ぶ", exact: true })
      .click();
    await inspect("pokemon");
    await sheet.getByRole("searchbox").fill("ドラパルト");
    await sheet.getByRole("option").click();
    await page
      .getByRole("button", { name: "サブポケモンを選ぶ（任意）", exact: true })
      .click();
    await expect(
      sheet.getByRole("option", { name: "ドラパルト", exact: true }),
    ).toBeDisabled();
    await sheet
      .getByRole("option", { name: "ヨノワール", exact: true })
      .click();
    await expect(
      page.getByText("メイン・サブ選択済み。変更する枠を選んでください。", {
        exact: true,
      }),
    ).toBeVisible();
  });

for (const width of [375, 1440])
  test(`selection form contract and keyboard ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const fixtureHTML = (await (await page.request.get(base)).text()).replace(
      "/src/main.tsx",
      "/tests/selection-harness.tsx",
    );
    await page.route("**/__selection_test", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: fixtureHTML,
      }),
    );
    await page.goto(`${base}/__selection_test`);
    const controlled = page.getByRole("combobox", {
      name: "制御値",
      exact: true,
    });
    const custom = await controlled.evaluate(
      (element) => element.tagName !== "SELECT",
    );
    await expect(
      page.getByRole("combobox", { name: "操作不可", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("combobox", { name: "エラー項目", exact: true }),
    ).toHaveAttribute("aria-invalid", "true");
    if (custom) {
      await controlled.click();
      await expect(
        page.getByRole("option", { name: "無効な候補", exact: true }),
      ).toBeDisabled();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(controlled).toContainText("候補B");
      await controlled.click();
      await page.getByRole("button", { name: "選択を閉じる" }).focus();
      await page.keyboard.press("Shift+Tab");
      await expect(
        page.getByRole("button", { name: "キャンセル", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(
        page.getByRole("button", { name: "選択を閉じる" }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(controlled).toBeFocused();
    } else {
      await controlled.focus();
      await controlled.press("Home");
      await controlled.press("ArrowDown");
      await controlled.press("ArrowDown");
      await controlled.press("Enter");
      await expect(controlled).toHaveValue("b");
    }
    await page.getByRole("button", { name: "送信", exact: true }).click();
    await expect(page.locator("output")).toBeEmpty();
    if (custom) {
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await page.getByRole("option", { name: "選択した値" }).click();
    } else
      await page
        .getByRole("combobox", { name: "必須項目", exact: true })
        .selectOption("yes");
    await page.getByRole("button", { name: "送信", exact: true }).click();
    if (custom) {
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await page.getByRole("option", { name: "次を選択" }).click();
    } else
      await page
        .getByRole("combobox", { name: "次の必須項目", exact: true })
        .selectOption("next");
    await page.getByRole("button", { name: "送信", exact: true }).click();
    await expect(page.locator("output")).toContainText('"controlled":"b"');
    await expect(page.locator("output")).toContainText('"required":"yes"');
    await expect(page.locator("output")).toContainText('"default":"second"');
    await expect(page.locator("output")).not.toContainText('"disabled"');
    await page.getByRole("button", { name: "リセット", exact: true }).click();
    const defaultControl = page.getByRole("combobox", {
      name: "既定値",
      exact: true,
    });
    if (custom) await expect(defaultControl).toContainText("既定の値");
    else await expect(defaultControl).toHaveValue("second");
    if (custom) await expect(controlled).toContainText("候補B");
    else await expect(controlled).toHaveValue("b");
  });

test("desktop selection and rich Pokemon dialog", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/__pokemon/catalog", (route) =>
    route.fulfill({ json: [{ id: 887, name: "ドラパルト" }] }),
  );
  await page.goto(base);
  await expect(
    page.getByRole("combobox", { name: "形式で絞り込み", exact: true }),
  ).toHaveJSProperty("tagName", "BUTTON");
  await page
    .getByRole("combobox", { name: "形式で絞り込み", exact: true })
    .click();
  await page.screenshot({ path: "docs/selection-sheet-1440-format.png" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
  await page
    .getByRole("button", { name: "メインポケモンを選ぶ", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({ path: "docs/selection-sheet-1440-pokemon.png" });
  await page.getByRole("searchbox", { name: "候補を検索" }).fill("どらぱると");
  await page.getByRole("option", { name: "ドラパルト", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "メインポケモンを選ぶ", exact: true }),
  ).toBeFocused();
});

test("opening/cancelling is clean; selecting marks an unsaved form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/__pokemon/catalog", (route) =>
    route.fulfill({ json: [{ id: 887, name: "ドラパルト" }] }),
  );
  page.removeAllListeners("dialog");
  let prompts = 0;
  page.on("dialog", (dialog) => {
    prompts++;
    void dialog.dismiss();
  });
  await page.goto(base);
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByRole("combobox", { name: "種類", exact: true }).click();
  await page.getByRole("button", { name: "キャンセル", exact: true }).click();
  await page.getByRole("combobox", { name: "種類", exact: true }).click();
  await page.getByRole("option", { name: "対面考察", exact: true }).click();
  await page
    .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
    .click();
  expect(prompts).toBe(0);
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
  await page
    .getByRole("button", { name: "メインポケモンを選ぶ", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "デッキ種類一覧へ戻る", exact: true })
    .click();
  expect(prompts).toBe(0);
  await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
  await page
    .getByRole("button", { name: "メインポケモンを選ぶ", exact: true })
    .click();
  await page.getByRole("option", { name: "ドラパルト", exact: true }).click();
  await page
    .getByRole("button", { name: "デッキ種類一覧へ戻る", exact: true })
    .click();
  expect(prompts).toBe(1);
  await expect(page.getByLabel("デッキ系統", { exact: true })).toBeVisible();
});
