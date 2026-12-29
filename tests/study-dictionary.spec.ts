import { mkdirSync, writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 1440, 1920])
  test(`compact search, retired URL migration and state isolation ${width}`, async ({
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
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.documents.push({
        ...s.documents[0],
        id: "draft-note",
        title: "draft-note",
        publication_state: "draft",
        scope: "private",
      });
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    const cards = page.locator(".document-grid > article");
    await expect(cards).toHaveCount(7);
    await expect(
      page.getByText("使用デッキから座学を探す", { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText("詳細条件", { exact: true })).toHaveCount(0);
    const search = page.getByLabel("キーワード・タグ", { exact: true }),
      used = page.getByRole("combobox", { name: "使用デッキ", exact: true }),
      scope = page.getByRole("combobox", { name: "表示対象", exact: true });
    const height = await page.evaluate(
      () =>
        document.querySelector(".result-count")!.getBoundingClientRect()
          .bottom -
        document.querySelector(".library-toolbar")!.getBoundingClientRect().top,
    );
    expect(height).toBeLessThanOrEqual(width < 700 ? 260 : 152);
    const legacy = {
      query: "手札",
      from: "ドラパルト",
      format: "エクストラ",
      env: "missing",
      kind: "video",
      status: "未検証",
      fromVariant: "存在しない型",
      to: "missing",
      toVariant: "none",
    };
    const hex = Array.from(
      new TextEncoder().encode(JSON.stringify(legacy)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    await page.goto(base + "/?library=" + hex + "#/studies");
    await expect(cards).toHaveCount(5);
    const normalized = await page.evaluate(() =>
      JSON.parse(
        new TextDecoder().decode(
          Uint8Array.from(
            new URL(location.href).searchParams.get("library")!.match(/.{2}/g)!,
            (x) => parseInt(x, 16),
          ),
        ),
      ),
    );
    expect(normalized).toEqual({ query: "手札", from: "ドラパルト" });
    await page
      .getByRole("button", { name: "検索・デッキをクリア", exact: true })
      .click();
    await expect(cards).toHaveCount(7);
    await chooseSelect(used, { label: "ドラパルト" });
    await expect(cards).toHaveCount(5);
    await page.goBack();
    await expect(cards).toHaveCount(7);
    await page.goForward();
    await expect(cards).toHaveCount(5);
    await page.reload();
    await expect(cards).toHaveCount(5);
    await cards
      .first()
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await expect(cards).toHaveCount(5);
    await search.fill("存在しない検索語");
    await search.dispatchEvent("compositionstart");
    await search.press("Enter");
    await search.dispatchEvent("compositionend");
    await expect(cards).toHaveCount(0);
    await expect(search).toHaveValue("存在しない検索語");
    await chooseSelect(scope, "drafts");
    await page
      .getByRole("button", { name: "検索・デッキをクリア", exact: true })
      .click();
    await expect(cards).toHaveCount(1);
    await expect(scope).toContainText("自分の下書きだけ");
    await chooseSelect(scope, "unreviewed");
    await expect(cards).toHaveCount(0);
    await page.getByRole("button", { name: "自分の座学", exact: true }).click();
    await expect(cards).toHaveCount(7);
    await scope.click();
    await expect(
      page.getByRole("option", { name: "未確認の他の人の座学", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await chooseSelect(scope, "drafts");
    await expect(cards).toHaveCount(1);
    await chooseSelect(scope, "all");
    await expect(cards).toHaveCount(7);
    await search.focus();
    await page.keyboard.press("Tab");
    await expect(used).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(scope).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "練習", exact: true }).click();
    const practiceFormat = page.getByRole("combobox", {
      name: "形式で絞り込み",
      exact: true,
    });
    await expect(practiceFormat).toContainText("エクストラ");
    await chooseSelect(practiceFormat, { label: "スタンダード" });
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await expect(cards).toHaveCount(7);
    await page.getByRole("button", { name: "自分の座学", exact: true }).click();
    await expect(cards).toHaveCount(7);
    const evidence = process.env.POKECA_FILTER_EVIDENCE;
    if (evidence) {
      mkdirSync(evidence, { recursive: true });
      await page.locator(".page-heading").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${evidence}/after-${width}-my-studies.png`,
        fullPage: true,
      });
      writeFileSync(
        `${evidence}/after-${width}.json`,
        JSON.stringify({ width, height }, null, 2),
      );
    }
  });
for (const width of [320, 375, 430, 1440, 1920])
  test(`long and unavailable family remains visible without tall hidden conditions ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const from = "とても長い使用系統".repeat(12),
      query = "長い検索文字".repeat(40);
    const token = Array.from(
      new TextEncoder().encode(
        JSON.stringify({ from, query, env: "retired", to: "retired" }),
      ),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    await page.goto(base + "/?library=" + token + "#/studies");
    const used = page.getByRole("combobox", {
        name: "使用デッキ",
        exact: true,
      }),
      scope = page.getByRole("combobox", { name: "表示対象", exact: true });
    await expect(used).toContainText(from + "（該当なし）");
    await expect(
      page.getByLabel("キーワード・タグ", { exact: true }),
    ).toHaveValue(query);
    await expect(
      page.getByText("条件に合う座学はありません。", { exact: true }).or(
        page.getByText("まだ座学はありません。最初の下書きを作成できます。", {
          exact: true,
        }),
      ),
    ).toBeVisible();
    await used.click();
    await expect(
      page.getByRole("option", { name: from + "（該当なし）", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(used).toContainText(from);
    const size = await page.evaluate(() => ({
      height:
        document.querySelector(".result-count")!.getBoundingClientRect()
          .bottom -
        document.querySelector(".library-toolbar")!.getBoundingClientRect().top,
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    expect(size.height).toBeLessThanOrEqual(width < 700 ? 260 : 152);
    expect(size.overflow).toBe(false);
    const evidence = process.env.POKECA_FILTER_EVIDENCE;
    if (evidence) {
      mkdirSync(evidence, { recursive: true });
      await page.locator(".page-heading").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${evidence}/after-long-${width}.png`,
        fullPage: true,
      });
    }
    await chooseSelect(scope, "drafts");
    await page
      .getByRole("button", { name: "検索・デッキをクリア", exact: true })
      .click();
    await expect(scope).toContainText("自分の下書きだけ");
    await expect(used).toContainText("すべて");
    await expect(
      page.getByLabel("キーワード・タグ", { exact: true }),
    ).toHaveValue("");
  });
for (const current of ["invalid", "", "standard", "all"])
  test(`practice format survives study normalization and reload: ${current || "empty"}`, async ({
    page,
  }) => {
    const token = Array.from(
      new TextEncoder().encode(
        JSON.stringify({ format: "エクストラ", env: "retired" }),
      ),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    await page.goto(
      base +
        "/?practiceFormat=" +
        current +
        "&library=" +
        token +
        "#/practices",
    );
    const format = page.getByRole("combobox", {
      name: "形式で絞り込み",
      exact: true,
    });
    const expected =
      current === "standard"
        ? "スタンダード"
        : current === "all"
          ? "すべて"
          : "エクストラ";
    await expect(format).toContainText(expected);
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await expect(page.locator(".library-toolbar")).toBeVisible();
    await page.getByRole("button", { name: "練習", exact: true }).click();
    await page.reload();
    await expect(format).toContainText(expected);
  });
