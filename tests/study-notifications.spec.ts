import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`notification read state is separate from LGTM ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const d = {
        revision: 1,
        content_version: 1,
        kind: "video",
        scope: "core",
        published: true,
        environment_id: s.settings[0].environment_id,
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "確認する本文" }],
            },
          ],
        },
        plain: "確認する本文",
        metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
      };
      s.documents = [
        { ...d, id: "other", owner: "someone", title: "他の人の座学" },
        { ...d, id: "own", owner: "demo", title: "自分の座学" },
      ];
      s.threads = [{ id: "incoming", document_id: "own", author: "someone" }];
      s.comments = [
        {
          id: "new-comment",
          thread_id: "incoming",
          author: "someone",
          body: "新しいコメント",
        },
      ];
      s.study_notifications = [
        {
          id: "event",
          recipient: "demo",
          document_id: "own",
          thread_id: "incoming",
          comment_id: "new-comment",
          kind: "comment",
          created_at: "2026-12-25T00:00:00Z",
          read_at: null,
        },
      ];
      s.study_review_states = [
        {
          id: "old",
          document_id: "other",
          user_id: "demo",
          practice_id: null,
          content_version: 1,
          method: "comment",
        },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await page.getByRole("button", { name: "プロフィールメニュー" }).click();
    await page.getByRole("button", { name: "お知らせ", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "自分が未LGTMの座学", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "他の人の座学", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("自分の座学：コメントが届きました", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "既読にする", exact: true }).click();
    await expect(
      page.getByText("表示するお知らせはありません。", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "他の人の座学", exact: true }),
    ).toBeVisible();
    await page.getByLabel("未読のお知らせだけ").uncheck();
    await page.getByRole("button", { name: "未読に戻す", exact: true }).click();
    await page
      .getByRole("button", { name: "座学を開く", exact: true })
      .first()
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await page
      .getByLabel("コメント", { exact: true })
      .fill("コメントだけではLGTMしない");
    await page
      .getByRole("button", { name: "全体 / 選択文章へ投稿", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: "自分の確認済みを取り消す",
        exact: true,
      }),
    ).toBeVisible();
    await page.goto(base + "/#/notifications");
    await expect(
      page.getByText("未LGTMの座学はありません。", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "既読にする", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/notifications-${width}.png`,
      fullPage: true,
    });
  });
