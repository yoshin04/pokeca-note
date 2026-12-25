import { test, expect } from "@playwright/test";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`dictionary family variant matchup history search empty ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const environment_id = state.settings[0].environment_id;
      const type = (id: string, family: string, variant: string) => ({
        id,
        family,
        variant,
        name: variant || family,
        icon: "◈",
        representative_pokemon: [
          { id: 887, name: "ドラパルト", source: "pokeapi" },
        ],
      });
      const doc = (
        id: string,
        family: string,
        variant: string,
        opponent: string,
      ) => ({
        id,
        owner: "demo",
        title: id,
        environment_id,
        published: true,
        kind: "matchup",
        scope: "private",
        plain: "手札干渉を研究",
        metadata: {
          used_type: type(id, family, variant),
          opponent_type: type(`opp-${id}`, opponent, "標準"),
          unifiedBodyVersion: 1,
        },
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "手札干渉を研究" }],
            },
          ],
        },
      });
      state.documents = [
        doc("bomb-note", "ドラパルト", "ボム", "ライコ"),
        doc("other-bomb-note", "ドラパルト", "ボム", "リザードン"),
        doc("blaze-note", "ドラパルト", "バシャ", "ライコ"),
        {
          ...doc("unclassified-note", "", "", "ライコ"),
          metadata: { from: "ドラパルトに見える旧表記" },
        },
        {
          ...doc("unpublished-note", "非公開", "秘密型", "ライコ"),
          published: false,
        },
      ];
      state.documents.push(
        {
          ...doc("extra-note", "ドラパルト", "別形式型", "ライコ"),
          environment_id: state.environments.find(
            (e: { format: string }) => e.format === "エクストラ",
          ).id,
        },
        {
          ...doc("shared-note", "共有系統", "共有型", "ライコ"),
          owner: "another-owner",
          scope: "practice",
        },
      );
      state.deck_types.push(type("unused", "資料のない系統", "秘密候補"));
      state.practice_studies = [
        { id: "ref1", document_id: "bomb-note", practice_id: "p1" },
        { id: "ref2", document_id: "bomb-note", practice_id: "p2" },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    });
    await page.reload();
    const family = page.getByRole("button", { name: /ドラパルト.*3件の座学/ });
    await expect(family).toBeVisible();
    await expect(
      page.getByRole("button", { name: /未分類・未設定.*1件/ }),
    ).toBeVisible();
    await expect(page.locator(".dictionary-index")).not.toContainText("非公開");
    await expect(page.locator(".dictionary-index")).not.toContainText(
      "資料のない系統",
    );
    await expect(
      page.getByRole("button", { name: "読む・コメント" }),
    ).toHaveCount(0);
    await page.screenshot({
      path: `test-results/dictionary-index-${width}.png`,
      fullPage: true,
    });
    await family.click();
    await expect(page.locator(".document-grid article")).toHaveCount(3);
    await page.getByRole("button", { name: "ボム", exact: true }).click();
    await expect(page.locator(".document-grid article")).toHaveCount(2);
    await chooseSelect(
      page.getByRole("combobox", { name: "相手系統で絞り込み", exact: true }),
      { label: "ライコ" },
    );
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await expect(page.locator(".document-grid")).toContainText("bomb-note");
    expect(
      [...page.url()].every((character) => character.charCodeAt(0) <= 127),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/dictionary-filtered-${width}.png`,
      fullPage: true,
    });
    await page.goBack();
    await expect(page.locator(".document-grid article")).toHaveCount(2);
    await page.goForward();
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page.reload();
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page.getByRole("button", { name: "読む・コメント" }).click();
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page.getByLabel("キーワード・タグ").fill("存在しない検索語");
    await expect(
      page.getByText("条件に合う座学はありません。", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "条件をすべて解除", exact: true })
      .click();
    await page.getByRole("button", { name: /未分類・未設定.*1件/ }).click();
    await expect(page.locator(".document-grid")).toContainText(
      "unclassified-note",
    );
    await page
      .getByRole("button", { name: "← 使用デッキの索引へ", exact: true })
      .click();
    await chooseSelect(
      page.getByRole("combobox", { name: "形式で絞り込み", exact: true }),
      { label: "エクストラ" },
    );
    await page.getByRole("button", { name: /ドラパルト.*1件の座学/ }).click();
    await expect(page.locator(".document-grid")).toContainText("extra-note");
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await page.getByText("詳細条件", { exact: true }).click();
    await chooseSelect(
      page.getByRole("combobox", { name: "環境（任意）", exact: true }),
      { label: "Hレギュ（本人指定）" },
    );
    await expect(
      page.getByText("条件に合う座学はありません。", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "条件をすべて解除", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: /共有系統.*1件の座学/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: "自分の座学", exact: true }).click();
    await expect(page.locator(".dictionary-index")).not.toContainText(
      "共有系統",
    );
    await expect(page.locator(".dictionary-index")).toContainText("非公開");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
