import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
async function open(page: import("@playwright/test").Page) {
  await page.goto(base);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.collection_runs = [];
    s.metagame_events = [];
    s.metagame_imports = [];
    s.collection_candidates = [];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await page.getByText("データ更新（管理者）", { exact: true }).click();
  await expect(
    page.getByRole("region", { name: "データ更新", exact: true }),
  ).toBeVisible();
}
for (const width of [320, 375, 430, 1440])
  test(`URL fetch candidates explicit selection and registration ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const panel = page.getByRole("region", { name: "データ更新", exact: true });
    await expect(panel).toContainText("実行履歴はありません");
    await panel.getByText("URLで取得予約", { exact: true }).click();
    const input = panel.getByLabel("大会ページURL");
    await input.fill("https://evil.example/path");
    await panel
      .getByRole("button", { name: "取得を予約", exact: true })
      .click();
    await expect(panel.getByRole("alert")).toContainText(
      "対応する大会ページURL",
    );
    await expect(input).toHaveValue("https://evil.example/path");
    await input.fill("https://pokekameshi.com/cityleague20261227/");
    const before = await page.evaluate(() =>
      JSON.stringify(
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_events,
      ),
    );
    await panel
      .getByRole("button", { name: "取得を予約", exact: true })
      .evaluate((b: HTMLButtonElement) => {
        b.click();
        b.click();
      });
    await expect(panel).toContainText("登録はまだ行っていません");
    expect(
      await page.evaluate(() =>
        JSON.stringify(
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).metagame_events,
        ),
      ),
    ).toBe(before);
    await expect(panel.getByRole("checkbox")).toHaveCount(2);
    await panel.getByRole("checkbox").first().check();
    await panel
      .getByRole("button", { name: "詳細を見る", exact: true })
      .first()
      .click();
    await expect(
      panel.getByRole("region", { name: "大会の抽出候補" }),
    ).toContainText("構築取得");
    await panel
      .getByRole("button", { name: "大会一覧へ戻る", exact: true })
      .click();
    await expect(panel.getByRole("checkbox").first()).toBeChecked();
    await page.screenshot({
      path: `/tmp/pokeca-item155-review-${width}.png`,
      fullPage: true,
    });
    await panel
      .getByRole("button", { name: "確認して登録", exact: true })
      .evaluate((b: HTMLButtonElement) => {
        b.click();
        b.click();
      });
    await expect(panel).toContainText("登録は完了しました");
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).collection_runs
            .length,
      ),
    ).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.reload();
    await page.getByRole("button", { name: "環境", exact: true }).click();
    await page.getByText("データ更新（管理者）", { exact: true }).click();
    await expect(panel).toContainText("登録済み");
    await panel.getByText("URLで取得予約", { exact: true }).click();
    await panel
      .getByLabel("大会ページURL")
      .fill("https://pokekameshi.com/cityleague20261227/");
    await panel
      .getByRole("button", { name: "取得を予約", exact: true })
      .click();
    await expect(panel).toContainText("既登録 16件");
    await expect(panel).toContainText("要確認 1大会");
    await expect(panel.getByRole("checkbox").first()).toBeDisabled();
    await expect(panel.getByRole("checkbox").nth(1)).toBeEnabled();
    await expect(panel).toContainText("既登録・変更なし");
  });
test("core member never sees operational controls", async ({ page }) => {
  await page.goto(base);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    const p = s.profiles.find((p: { id: string }) => p.id === "demo");
    p.role = "core";
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await expect(
    page.getByText("データ更新（管理者）", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("大会ページURL")).toHaveCount(0);
});
for (const mode of ["queued", "fetching", "incomplete", "conflict", "failed"])
  test(`collection ${mode} stays distinct and keeps safe actions`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto(base);
    await page.evaluate(
      ({ mode }) => {
        const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
        const event = s.metagame_events?.[0]?.data ?? {
          eventId: "999155001",
          date: "2026-12-27",
          title: "架空大会",
          format: "スタンダード",
          regulation: "H以降",
          coverage: "上位16",
          results: [
            {
              key: "deck-fixture",
              deckId: "fixture",
              rank: 1,
              family: "架空分類",
              variant: "",
              cards: null,
              sources: [
                {
                  url: "https://pokekameshi.com/cityleague20261227/",
                  rawClassification: "優勝 架空分類",
                },
              ],
            },
          ],
        };
        const id = "11111111-1111-4111-8111-111111111111";
        s.collection_runs = [
          {
            id,
            kind: "daily",
            status:
              mode === "queued"
                ? "queued"
                : mode === "fetching"
                  ? "fetching"
                  : mode === "failed"
                    ? "failed"
                    : "partial",
            created_at: new Date(
              Date.now() - (mode === "queued" ? 2 * 3600000 : 0),
            ).toISOString(),
            lease_until:
              mode === "fetching"
                ? new Date(Date.now() + 600000).toISOString()
                : null,
            failures:
              mode === "failed"
                ? [
                    {
                      reason: "fetch_timeout",
                      url: "https://pokekameshi.com/cityleague20261227/",
                    },
                  ]
                : [],
            summary: {
              registered: 0,
              duplicates: 0,
              review: mode === "incomplete" || mode === "conflict" ? 1 : 0,
            },
          },
        ];
        s.collection_candidates = ["incomplete", "conflict"].includes(mode)
          ? [
              {
                id: "22222222-2222-4222-8222-222222222222",
                run_id: id,
                event_id: event.eventId,
                label: "架空の非常に長い大会名".repeat(10),
                status: mode,
                payload: event,
                previous:
                  mode === "conflict"
                    ? {
                        ...event,
                        results: event.results.map(
                          (r: Record<string, unknown>) => ({
                            ...r,
                            family: "以前の分類",
                          }),
                        ),
                      }
                    : null,
                issues: [
                  mode === "incomplete"
                    ? "classification_missing"
                    : "existing_conflict",
                ],
                registered: 0,
                duplicates: 0,
              },
            ]
          : [];
        localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
      },
      { mode },
    );
    await page.reload();
    await page.getByRole("button", { name: "環境", exact: true }).click();
    await page.getByText("データ更新（管理者）", { exact: true }).click();
    const panel = page.getByRole("region", { name: "データ更新", exact: true });
    if (mode === "queued") {
      await expect(panel).toContainText("取得予約済み");
      await expect(panel).toContainText("次回の定期更新で処理します");
      await expect(panel).not.toContainText("更新が停止しています");
    } else if (mode === "fetching") {
      await expect(panel.getByRole("status").first()).toHaveText("取得中");
      await expect(
        panel.getByRole("button", { name: "確認して登録", exact: true }),
      ).toHaveCount(0);
    } else if (mode === "failed") {
      await expect(panel).toContainText("取得失敗");
      await panel
        .getByRole("button", { name: "失敗分を再予約", exact: true })
        .click();
      await expect(panel).toContainText("登録はまだ行っていません");
    } else {
      await panel
        .getByRole("button", { name: "詳細を見る", exact: true })
        .click();
      await expect(panel).toContainText(
        mode === "conflict" ? "既存の結果と異なります" : "分類を取得できません",
      );
      await expect(
        panel.getByRole("button", { name: "確認して登録", exact: true }),
      ).toHaveCount(0);
      await panel
        .getByRole("button", { name: "大会一覧へ戻る", exact: true })
        .click();
      await expect(panel.getByRole("checkbox")).toBeDisabled();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
