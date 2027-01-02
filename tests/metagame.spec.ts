import { test, expect } from "@playwright/test";
import { fictionalMetagame } from "../src/infrastructure/metagame/demoMetagame";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
async function seed(page: import("@playwright/test").Page, mode = "normal") {
  await page.goto(base);
  await page.evaluate(
    ({ events, mode }) => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.metagame_events = mode === "empty" ? [] : events;
      if (mode === "no-cards")
        s.metagame_events.forEach(
          (e: { data: { results: { cards: unknown }[] } }) =>
            e.data.results.forEach((r) => (r.cards = null)),
        );
      if (mode === "gap") s.metagame_events.splice(2, 1);
      s.metagame_imports = [
        {
          id: "fixture-success",
          status: "success",
          created_at: "2026-12-01T00:00:00Z",
        },
      ];
      if (mode === "stale")
        s.metagame_imports.push({
          id: "fixture-fail",
          status: "failed",
          created_at: "2099-01-01T00:00:00Z",
        });
      s.practices = [
        {
          id: "meta-practice",
          owner: "demo",
          title: "架空の次回練習",
          starts: new Date(Date.now() + 86400000).toISOString(),
          ends: new Date(Date.now() + 90000000).toISOString(),
          environment_id: s.settings[0].environment_id,
        },
      ];
      s.participants = [{ practice_id: "meta-practice", user_id: "demo" }];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    },
    { events: fictionalMetagame(), mode },
  );
  await page.reload();
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await expect(page.getByRole("region", { name: "環境考察" })).toBeVisible();
  await expect(page.getByText("読込中…", { exact: true })).not.toBeVisible();
}
for (const width of [320, 375, 430, 1440])
  test(`environment results to trend construction practice and private study ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page);
    const feature = page.getByRole("region", { name: "環境考察" });
    await expect(feature).toContainText("16件");
    await feature.getByRole("button", { name: "28日間", exact: true }).click();
    await expect(feature).toContainText("64件");
    await expect(feature).toContainText("観測のない週");
    await expect(
      feature.getByRole("button", { name: "次回の練習に追加", exact: true }),
    ).toHaveCount(0);
    await feature.getByRole("button", { name: "7日間", exact: true }).click();

    await expect(feature).toContainText("参考");
    await expect(
      feature.getByRole("button", { name: "次回の練習に追加", exact: true }),
    ).toHaveCount(1);
    await page.screenshot({
      path: `/tmp/pokeca-item153-overview-${width}.png`,
      fullPage: true,
    });
    const ranking = await page.locator(".metagame-ranking").boundingBox(),
      next = await page.locator(".metagame-next-summary").boundingBox();
    if (width < 1100) expect(next!.y).toBeGreaterThan(ranking!.y);
    else expect(next!.x).toBeGreaterThan(ranking!.x + ranking!.width);
    await expect(page.locator(".dashboard-composition")).toContainText("16件");
    const shares = await page
      .locator(".dashboard-donut circle")
      .evaluateAll((nodes) =>
        nodes.reduce(
          (sum, n) =>
            sum + Number(n.getAttribute("stroke-dasharray")!.split(" ")[0]),
          0,
        ),
      );
    expect(shares).toBeCloseTo(100);
    await feature
      .getByRole("button", { name: "次回の練習に追加", exact: true })
      .click();
    let dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("架空ドラパルト");
    await dialog
      .getByRole("button", { name: "追加する", exact: true })
      .evaluate((b: HTMLButtonElement) => {
        b.click();
        b.click();
      });
    await expect(dialog).not.toBeVisible();
    await expect(
      feature.getByText("練習候補に追加しました。", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!)
            .metagame_practice_targets.length,
      ),
    ).toBe(1);
    await feature
      .getByRole("button", { name: "練習会を開く", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "自分の環境練習候補", exact: true }),
    ).toBeVisible();
    await page.goBack();
    await expect(
      feature.getByRole("button", { name: "追加を取り消す", exact: true }),
    ).toBeVisible();
    await feature
      .getByRole("button", { name: "追加を取り消す", exact: true })
      .click();
    await expect(
      feature.getByText("練習候補への追加を取り消しました。", { exact: true }),
    ).toBeVisible();
    await page.locator("#environment-trend").scrollIntoViewIfNeeded();
    await expect(page.locator(".metagame-chart")).toBeVisible();
    const plot = page.locator(".metagame-chart");
    await expect
      .poll(() => plot.evaluate((node) => node.scrollWidth <= node.clientWidth))
      .toBe(true);
    const latest = plot.getByRole("button", { name: /架空ドラパルト 50%$/ });
    await expect(latest).toHaveCount(1);
    const plotBounds = await plot.boundingBox(),
      latestBounds = await latest.boundingBox();
    expect(latestBounds!.x).toBeGreaterThanOrEqual(plotBounds!.x);
    expect(latestBounds!.x + latestBounds!.width).toBeLessThanOrEqual(
      plotBounds!.x + plotBounds!.width,
    );
    expect(
      await plot
        .locator("svg")
        .evaluate((svg) => getComputedStyle(svg).fontSize),
    ).toBe("13px");
    for (const marker of await plot
      .getByRole("button", { name: /週 架空.*50%$/ })
      .all()) {
      const family = (await marker.getAttribute("aria-label"))!
        .split("週 ")[1]
        .split(" ")[0];
      await marker.click();
      await expect(feature.getByRole("status").last()).toContainText(family);
    }
    await latest.click();
    await expect(feature.getByRole("status").last()).toContainText(
      "8/16件 50%",
    );
    await plot.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `/tmp/pokeca-item153-trend-six-${width}.png`,
    });
    await chooseSelect(feature.getByLabel("推移の期間", { exact: true }), "4");
    await page.screenshot({
      path: `/tmp/pokeca-item153-trend-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const point = page.locator(".metagame-chart [role=button]").first();
    // A following flat segment must not cover an earlier point's hit area.
    await point.click({ timeout: 5000 });
    await expect(feature.getByRole("status").last()).toContainText("/16件");
    await point.focus();
    await point.press("Enter");
    await expect(feature.getByRole("status").last()).toContainText("/16件");
    for (const button of await page.locator(".metagame-legend button").all())
      await button.click();
    await expect(
      feature.getByText("凡例を選択して推移を表示してください。", {
        exact: true,
      }),
    ).toBeVisible();
    await page.locator(".metagame-legend button").first().click();
    await page.locator(".metagame-ranking").scrollIntoViewIfNeeded();
    await page
      .locator(".metagame-rank")
      .filter({ hasText: "架空ドラパルト" })
      .click();
    await feature
      .getByRole("button", { name: "構築の変化", exact: true })
      .click();
    await expect(feature).toContainText("2枚を差し替え");
    await expect(feature).toContainText("60枚");
    await expect(feature).toContainText("100%");
    await page.screenshot({
      path: `/tmp/pokeca-item153-construction-${width}.png`,
      fullPage: true,
    });
    await feature
      .getByRole("button", { name: "環境一覧に戻る", exact: true })
      .click();
    await feature
      .getByRole("button", { name: "出典・入力データ", exact: true })
      .click();
    dialog = page.getByRole("dialog");
    await dialog.locator("details summary").first().click();
    await expect(dialog).toContainText("分類raw");
    await expect(dialog.locator("a").first()).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await feature
      .getByRole("button", { name: "根拠・生成ルール", exact: true })
      .click();
    dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("観測事実");
    await expect(dialog).toContainText("仮説");
    await expect(dialog).toContainText("精度保証ではありません");
    await dialog.getByRole("button", { name: "閉じる", exact: true }).click();
    await feature
      .getByRole("button", { name: "座学の下書きにする", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "下書きとして保存", exact: true })
      .click();
    await expect(page.getByLabel("公開状態")).toContainText("下書き");
    const doc = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.at(-1),
    );
    expect(doc.scope).toBe("private");
    expect(doc.publication_state).toBe("draft");
    expect(doc.plain).toContain("観測事実");
    expect(doc.plain).toContain("仮説");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
for (const mode of ["empty", "no-cards", "gap", "stale"])
  test(`metagame distinguishes ${mode} without fake values`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seed(page, mode);
    const f = page.getByRole("region", { name: "環境考察" });
    if (mode === "empty") {
      await expect(f).toContainText("まだ入賞結果がありません");
      await expect(page.locator(".metagame-rank")).toHaveCount(0);
    } else if (mode === "no-cards") {
      await page.locator(".metagame-rank").first().click();
      await f.getByRole("button", { name: "構築の変化", exact: true }).click();
      await expect(f).toContainText(
        "カード別構築データがないため比較できません",
      );
      await expect(f.locator("table")).toHaveCount(0);
    } else if (mode === "gap") {
      await page.locator("#environment-trend").scrollIntoViewIfNeeded();
      await expect(f).toContainText("欠損週（0%ではありません）");
    } else await expect(f.getByRole("alert")).toContainText("最終成功");
  });
test("admin CSV import keeps last successful result on conflict and can retry safely", async ({
  page,
}) => {
  await seed(page, "empty");
  const f = page.getByRole("region", { name: "環境考察" });
  await f.getByText("データ更新（管理者）", { exact: true }).click();
  await f.getByText("CSVによる保守取込（通常は不要）", { exact: true }).click();
  const header =
    "record_kind,event_id,event_date,event_title,format,regulation,coverage,result_key,rank,official_deck_id,family,variant,raw_classification,source_url,cards";
  const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const csv =
    header +
    `\nresult,1170207,${date},架空CSV大会,スタンダード,H以降,上位16,top16-01,1,fictional-a,CSV系統,型A,分類raw,https://example.invalid/csv,`;
  await f.getByLabel("CSVデータ").fill(csv);
  await f
    .getByRole("button", { name: "確認した結果を取り込む", exact: true })
    .click();
  await expect(page.locator(".metagame-rank")).toContainText("CSV系統");
  const successful = await page.evaluate(() =>
    JSON.stringify(
      JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_events,
    ),
  );
  const successfulRuns = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_imports
        .length,
  );
  for (const malformed of [
    csv.replace(",1,fictional-a", ',"1"0,fictional-a'),
    csv.replace(",1170207,", ',"1170207"5,'),
  ]) {
    await f.getByLabel("CSVデータ").fill(malformed);
    await f
      .getByRole("button", { name: "確認した結果を取り込む", exact: true })
      .click();
    await expect(f.getByRole("alert")).toContainText(
      "CSVの引用符の後に不正な文字",
    );
    expect(
      await page.evaluate(() =>
        JSON.stringify(
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_events,
        ),
      ),
    ).toBe(successful);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_imports
            .length,
      ),
    ).toBe(successfulRuns);
    await expect(f.getByLabel("CSVデータ")).toHaveValue(malformed);
  }
  await f
    .getByLabel("CSVデータ")
    .fill(csv.replace("fictional-a", "conflicting-deck"));
  await f
    .getByRole("button", { name: "確認した結果を取り込む", exact: true })
    .click();
  await expect(f).toContainText("既存結果と一致しないため");
  await expect(page.locator(".metagame-rank")).toContainText("CSV系統");
  await expect(f.getByLabel("CSVデータ")).toHaveValue(
    csv.replace("fictional-a", "conflicting-deck"),
  );
  await f.getByLabel("CSVデータ").fill(csv);
  await f
    .getByRole("button", { name: "確認した結果を取り込む", exact: true })
    .click();
  await expect(f).toContainText("取込を完了しました");
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_events[0]
          .data.results.length,
    ),
  ).toBe(1);
});

// Touch uses the same earlier flat point hit area as mouse/keyboard.
test("flat trend points remain tappable under following segments", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await seed(page);
    const feature = page.getByRole("region", { name: "環境考察" });
    const point = page.locator(".metagame-chart [role=button]").first();
    await point.tap({ timeout: 5000 });
    await expect(feature.getByRole("status").last()).toContainText("68.8%");
    await point.focus();
    await point.press("Space");
    await expect(point).toBeFocused();
    await expect(feature.getByRole("status").last()).toContainText("/16件");
  } finally {
    await context.close();
  }
});
