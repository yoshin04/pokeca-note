import process from "node:process";
import { chooseSelect } from "./choose-select";
import { test, expect } from "@playwright/test";
const demoURL = process.env.POKECA_UI_URL || "http://127.0.0.1:5173";
for (const width of [320, 375, 390, 430, 1440])
  test(`select size and dedicated pages ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${demoURL}`);
    const check = async (name: string) => {
      const values = await page
        .locator("select:not([aria-hidden=true]), .select-trigger")
        .evaluateAll((ns) =>
          ns
            .filter((n) => n.getBoundingClientRect().width)
            .map((n) => {
              const s = getComputedStyle(n),
                r = n.getBoundingClientRect(),
                p = n.parentElement!.getBoundingClientRect();
              return {
                h: r.height,
                w: r.width,
                font: parseFloat(s.fontSize),
                right: parseFloat(s.paddingRight),
                left: parseFloat(s.paddingLeft),
                parent: p.width,
              };
            }),
        );
      for (const v of values) {
        expect(v.h).toBeGreaterThanOrEqual(48);
        expect(v.font).toBeGreaterThanOrEqual(16);
        expect(v.w).toBeGreaterThanOrEqual(width === 320 ? 220 : 250);
        expect(v.right).toBeGreaterThanOrEqual(14);
        expect(v.left).toBeGreaterThanOrEqual(14);
        expect(v.w).toBeGreaterThanOrEqual(v.parent - 2);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const visibleSelect =
        name === "long-value"
          ? page.getByRole("combobox", { name: "使用デッキ", exact: true })
          : page
              .locator(
                "select:not([aria-hidden=true]):visible, .select-trigger:visible",
              )
              .first();
      if (await visibleSelect.count())
        await visibleSelect.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `docs/select-pages-${width}-${name}.png` });
    };
    await expect(
      page.getByRole("heading", { name: "座学ライブラリ", exact: true }),
    ).toBeVisible();
    await page.getByLabel("キーワード・タグ").fill("保持する検索");
    await check("library");
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await check("study");
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await page.getByLabel("タイトル", { exact: true }).fill("未保存の座学");
    page.once("dialog", (d) => d.dismiss());
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(page.getByLabel("タイトル", { exact: true })).toHaveValue(
      "未保存の座学",
    );
    page.once("dialog", (d) => d.dismiss());
    await page.goBack();
    await expect(page.getByLabel("タイトル", { exact: true })).toHaveValue(
      "未保存の座学",
    );
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("heading", { name: "未保存の座学", exact: true }),
    ).toBeVisible();
    await expect(page.locator("form[data-study-form]")).toHaveCount(0);
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(page.getByLabel("キーワード・タグ")).toHaveValue(
      "保持する検索",
    );
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await expect(page.getByLabel("デッキ系統", { exact: true })).toHaveCount(0);
    await page.getByLabel("デッキ種類を名称検索").fill("ドラパ");
    await page.getByRole("button", { name: "＋ デッキ種類を登録" }).click();
    await expect(page.locator(".type-grid")).toHaveCount(0);
    await page.getByLabel("デッキ系統", { exact: true }).fill("長い名称の系統");
    await page
      .getByLabel("型の名前（任意）")
      .fill("長い名前でも使用デッキと相手デッキを確認できる種類");
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect(page.getByLabel("デッキ種類を名称検索")).toHaveValue("ドラパ");
    await page.getByLabel("デッキ種類を名称検索").fill("");
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    const select = page.getByRole("combobox", {
      name: "使用デッキ",
      exact: true,
    });
    await chooseSelect(select, {
      label:
        "◈ 長い名前でも使用デッキと相手デッキを確認できる種類（長い名称の系統）",
    });
    await expect(page.locator(".type-picker .select-value")).toContainText(
      "長い名前でも使用デッキと相手デッキを確認できる種類",
    );
    await select.focus();
    await expect(select).toBeFocused();
    await select.press("Tab");
    await expect(select).not.toBeFocused();
    await check("long-value");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "練習", exact: true }).click();
    await expect(page.getByLabel("テーマ", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "＋ 練習会を登録" }).click();
    await check("practice");
    await page
      .getByLabel("テーマ", { exact: true })
      .fill("専用フォーム\n複数行");
    await page.getByLabel("場所", { exact: true }).fill("会議室");
    await page.getByLabel("開始（端末の時間帯）").fill("2026-12-19T18:00");
    await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T20:00");
    await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T17:00");
    await page.getByRole("button", { name: "練習回を作成" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "終了は開始より後にしてください",
    );
    await expect(page.getByLabel("テーマ", { exact: true })).toHaveValue(
      "専用フォーム\n複数行",
    );
    await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T20:00");
    await page.getByRole("button", { name: "練習回を作成" }).click();
    await expect(page.locator(".practice-theme")).toHaveText(
      "専用フォーム\n複数行",
    );
    await page.getByRole("button", { name: "この練習回を編集" }).click();
    await expect(page.getByLabel("テーマ", { exact: true })).toHaveValue(
      "専用フォーム\n複数行",
    );
    page.once("dialog", (d) => d.accept());
    await page.getByLabel("テーマ", { exact: true }).fill("破棄する変更");
    await page.getByRole("button", { name: "練習会一覧へ戻る" }).click();
    await expect(page.locator(".practice-theme")).toHaveText(
      "専用フォーム\n複数行",
    );
    await page.goBack();
    await expect(page.getByLabel("テーマ", { exact: true })).toHaveValue(
      "専用フォーム\n複数行",
    );
    await page.goForward();
    await expect(
      page.getByRole("button", { name: "＋ 練習会を登録" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "メンバー", exact: true }).click();
    await page
      .getByRole("button", { name: "デモ用の承認待ちアカウントを追加" })
      .click();
    await check("members");
    await page.getByRole("button", { name: "環境", exact: true }).click();
    await check("environment");
  });
for (const width of [375, 1440])
  test(`library history retains filters, scroll and saved user text ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${demoURL}`);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.documents = Array.from({ length: 20 }, (_, i) => ({
        id: `history-${i}`,
        owner: "demo",
        title: `履歴確認${i}`,
        kind: "matchup",
        scope: "private",
        environment_id: "00000000-0000-0000-0000-000000000001",
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "ユーザーの辞書という本文は変更しない" },
              ],
            },
          ],
        },
        plain: "ユーザーの辞書という本文は変更しない",
        metadata: { unifiedBodyVersion: 1 },
        revision: 1,
      }));
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await page.getByLabel("キーワード・タグ").fill("履歴確認");
    const card = page.locator(".document-grid article").filter({
      has: page.getByRole("heading", { name: "履歴確認19", exact: true }),
    });
    const read = card.getByRole("button", { name: "読む・コメント" });
    await read.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() =>
      innerWidth >= 1000 ? scrollY : document.querySelector("main")!.scrollTop,
    );
    await read.click();
    await expect(page.locator(".tiptap")).toContainText(
      "ユーザーの辞書という本文は変更しない",
    );
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(page.getByLabel("キーワード・タグ")).toHaveValue("履歴確認");
    await expect
      .poll(() =>
        page.evaluate(() =>
          innerWidth >= 1000
            ? scrollY
            : document.querySelector("main")!.scrollTop,
        ),
      )
      .toBeCloseTo(y, 0);
    await read.click();
    await page.reload();
    await expect(page.locator(".tiptap")).toContainText(
      "ユーザーの辞書という本文は変更しない",
    );
  });
