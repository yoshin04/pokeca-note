import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`practice origin, notification, Back and forbidden routes keep separate conversations ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.profiles[0].role = "core";
      const environment_id = s.settings[0].environment_id;
      s.documents = [
        {
          id: "shared-context",
          owner: "peer",
          title: "回別の原本",
          scope: "private",
          published: true,
          kind: "video",
          revision: 1,
          content_version: 1,
          environment_id,
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "各回で会話を分ける本文" }],
              },
            ],
          },
          plain: "各回で会話を分ける本文",
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        },
      ];
      s.practices = ["a", "b"].map((id) => ({
        id: `context-${id}`,
        owner: "demo",
        title: `練習${id.toUpperCase()}`,
        environment_id,
        starts: "2035-01-01T10:00:00Z",
        ends: "2035-01-01T11:00:00Z",
      }));
      s.participants = s.practices.map((p: { id: string }) => ({
        practice_id: p.id,
        user_id: "demo",
      }));
      s.practice_studies = s.practices.map((p: { id: string }) => ({
        practice_id: p.id,
        document_id: "shared-context",
        shared_by: "peer",
      }));
      s.threads = ["a", "b"].map((id) => ({
        id: `thread-${id}`,
        document_id: "shared-context",
        practice_id: `context-${id}`,
        author: "peer",
        anchor: null,
        resolved: false,
      }));
      s.comments = ["a", "b"].map((id) => ({
        id: `comment-${id}`,
        thread_id: `thread-${id}`,
        author: "peer",
        body: `会話${id.toUpperCase()}だけ`,
      }));
      s.study_review_states = [];
      s.study_notifications = [
        {
          id: "context-notice",
          recipient: "demo",
          document_id: "shared-context",
          thread_id: "thread-b",
          comment_id: "comment-b",
          kind: "reply",
          created_at: "2035-01-01T12:00:00Z",
          read_at: null,
        },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    const pane = page.locator(".comment-pane");
    const show = async () => {
      if (width < 1000)
        await page
          .getByRole("button", { name: "コメントを開く", exact: true })
          .click();
    };
    const hide = async () => {
      if (width < 1000)
        await page
          .getByRole("button", { name: "本文へ戻る", exact: true })
          .click();
      await page.waitForFunction(() => !history.state?.commentSheet);
    };
    await page.goto(base + "/#/studies/shared-context");
    await expect(pane).toHaveAttribute("data-comment-context", "unavailable");
    await show();
    await expect(page.getByLabel("コメント", { exact: true })).toBeDisabled();
    await expect(
      page.getByLabel("コメント・確認の共有先", { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText("会話Aだけ", { exact: true })).toHaveCount(0);
    await hide();
    for (const id of ["a", "b"]) {
      await page.goto(base + `/#/practices/context-${id}`);
      await page
        .getByRole("button", { name: "回別の原本（原本・最新）", exact: true })
        .click();
      await expect(page).toHaveURL(
        new RegExp(`#/practices/context-${id}/studies/shared-context$`),
      );
      await expect(pane).toHaveAttribute(
        "data-comment-context",
        `context-${id}`,
      );
      await show();
      await expect(
        page.getByText(`会話${id.toUpperCase()}だけ`, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(`会話${id === "a" ? "B" : "A"}だけ`, { exact: true }),
      ).toHaveCount(0);
      await page
        .getByLabel("コメント", { exact: true })
        .fill(`新しい${id}へのコメント`);
      await page
        .getByRole("button", { name: "全体 / 選択文章へ投稿", exact: true })
        .click();
      await expect(
        page.getByText(`新しい${id}へのコメント`, { exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate((body) => {
          const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
          const c = s.comments.find((c: { body: string }) => c.body === body);
          return s.threads.find((t: { id: string }) => t.id === c.thread_id)
            .practice_id;
        }, `新しい${id}へのコメント`),
      ).toBe(`context-${id}`);
      await hide();
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`#/practices/context-${id}$`));
      await page.goForward();
      await expect(pane).toHaveAttribute(
        "data-comment-context",
        `context-${id}`,
      );
    }
    await page
      .getByRole("button", { name: "お知らせを開く", exact: true })
      .click();
    const notification = page.getByRole("article").filter({
      has: page.getByRole("heading", {
        name: "回別の原本：返信が届きました",
        exact: true,
      }),
    });
    await notification
      .getByRole("button", { name: "座学を開く", exact: true })
      .click();
    await expect(page).toHaveURL(
      /#\/practices\/context-b\/studies\/shared-context$/,
    );
    await expect(pane).toHaveAttribute("data-comment-context", "context-b");
    await expect(page.getByText("会話Bだけ", { exact: true })).toBeVisible();
    await expect(page.getByText("会話Aだけ", { exact: true })).toHaveCount(0);
    await hide();
    await page.goto(base + "/#/practices/not-a-member/studies/shared-context");
    await expect(pane).toHaveAttribute("data-comment-context", "unavailable");
    await show();
    await expect(page.getByLabel("コメント", { exact: true })).toBeDisabled();
    await expect(page.getByText("会話Bだけ", { exact: true })).toHaveCount(0);
  });
