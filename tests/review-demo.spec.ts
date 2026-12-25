import { test, expect } from "@playwright/test";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_REVIEW_DEMO_URL || "http://127.0.0.1:5196";
test.skip(
  !process.env.POKECA_REVIEW_DEMO_URL,
  "Explicit offline demo URL required",
);
for (const width of [320, 375, 430, 1440])
  test(`offline fictional review UI is usable without backend ${width}`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const unexpected: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (
        url.protocol.startsWith("http") &&
        url.origin !== new URL(base).origin
      )
        unexpected.push(url.origin);
    });
    const response = await request.get(base);
    expect(response.headers()["content-security-policy"]).toContain(
      "connect-src 'none'",
    );
    await page.goto(base);
    await expect(
      page.getByRole("complementary", { name: "架空データ専用デモ" }),
    ).toContainText("本番には接続しません");
    await page
      .getByRole("button", { name: "すべての座学を見る", exact: true })
      .click();
    const card = page
      .getByRole("article")
      .filter({
        has: page.getByRole("heading", {
          name: "【架空】ドラパルト対ライコの序盤メモ",
          exact: true,
        }),
      });
    await card
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await page
      .getByLabel("コメント", { exact: true })
      .fill("デモの操作確認です😀\n返信を試せます。");
    await page
      .getByRole("button", { name: "全体 / 選択文章へ投稿", exact: true })
      .click();
    await expect(
      page.getByText("デモの操作確認です😀\n返信を試せます。", { exact: true }),
    ).toBeVisible();
    if (width < 1000)
      await page
        .getByRole("button", { name: "本文へ戻る", exact: true })
        .click();
    await page.getByRole("button", { name: "プロフィールメニュー" }).click();
    await page.getByRole("button", { name: "お知らせ", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "既読にする", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "既読にする", exact: true }).click();
    await expect(
      page.getByText("表示するお知らせはありません。", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "架空の参加リンクを開く", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "【架空】リンクから参加する練習",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "この練習に参加する", exact: true })
      .click();
    await chooseSelect(
      page.getByLabel("使用デッキ予定", { exact: true }),
      "review-demo-used",
    );
    await chooseSelect(
      page.getByLabel("対面デッキ予定", { exact: true }),
      "review-demo-opponent",
    );
    await page.getByRole("button", { name: "予定を提出", exact: true }).click();
    await expect(
      page.getByText("予定を提出済み", { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/offline-demo-${width}.png`,
      fullPage: true,
    });
    expect(unexpected).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
