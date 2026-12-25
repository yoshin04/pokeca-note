import { chooseSelect } from "./choose-select";
import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`personal review queue, contexts, version and cancellation ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.profiles[0].role = "core";
      const document = {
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
        { ...document, id: "review-a", owner: "someone", title: "他人の座学A" },
        { ...document, id: "review-b", owner: "someone", title: "他人の座学B" },
        { ...document, id: "review-own", owner: "demo", title: "自分の資料" },
      ];
      s.practices = [
        { id: "review-p", owner: "someone", title: "参加中の回" },
        { id: "review-secret", owner: "someone", title: "非参加の秘密の回" },
      ];
      s.participants = [{ practice_id: "review-p", user_id: "demo" }];
      s.practice_studies = [
        { id: "grant-p", document_id: "review-a", practice_id: "review-p" },
        {
          id: "grant-q",
          document_id: "review-a",
          practice_id: "review-secret",
        },
      ];
      s.threads = [
        {
          id: "historical",
          document_id: "review-a",
          practice_id: "review-p",
          author: "someone",
        },
      ];
      s.comments = [
        {
          id: "historical-comment",
          thread_id: "historical",
          author: "demo",
          body: "版が不明な過去コメント",
        },
      ];
      s.study_review_states = [
        {
          id: "others-state",
          document_id: "review-b",
          user_id: "someone-else",
          practice_id: null,
          content_version: 1,
          method: "comment",
        },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    const queue = page.getByLabel("自分が未LGTMの他の人の座学だけ", {
      exact: true,
    });
    await queue.check();
    await expect(page.locator(".document-grid article")).toHaveCount(2);
    await expect(
      page.getByRole("heading", { name: "自分の資料", exact: true }),
    ).toHaveCount(0);
    const cardA = () =>
      page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "他人の座学A", exact: true }),
      });
    await expect(cardA().getByLabel("自分の確認状況")).toContainText(
      "座学の原本：自分は未確認",
    );
    await expect(cardA()).not.toContainText("非参加の秘密の回");
    await cardA()
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await expect(
      page.getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("pokeca-demo-v1")!,
          ).study_review_states.filter(
            (r: { user_id: string }) => r.user_id === "demo",
          ).length,
      ),
    ).toBe(0);
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      let fail = true;
      Storage.prototype.setItem = function (k, v) {
        if (k === "pokeca-demo-v1" && fail) {
          fail = false;
          throw Error("review fixture failure");
        }
        return original.call(this, k, v);
      };
    });
    await page
      .getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("status", { includeHidden: true }),
    ).toContainText("review fixture failure");
    await page
      .getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      })
      .dblclick();
    await expect(
      page.getByRole("button", {
        name: "自分の確認済みを取り消す",
        exact: true,
      }),
    ).toBeVisible();
    await chooseSelect(
      page.getByLabel("コメント・確認の共有先", { exact: true }),
      "review-p",
    );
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
    expect(
      await page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("pokeca-demo-v1")!,
          ).study_review_states.filter(
            (r: { user_id: string }) => r.user_id === "demo",
          ).length,
      ),
    ).toBe(2);
    if (width < 1000)
      await page
        .getByRole("button", { name: "本文へ戻る", exact: true })
        .click();
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await queue.check();
    await expect(page.locator(".document-grid article")).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "他人の座学B", exact: true }),
    ).toBeVisible();
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const d = s.documents.find((d: { id: string }) => d.id === "review-a");
      d.content_version = 2;
      d.revision = 2;
      d.plain = "更新された本文";
      d.body.content[0].content[0].text = d.plain;
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await queue.check();
    await expect(page.locator(".document-grid article")).toHaveCount(2);
    await cardA()
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await page
      .getByLabel("コメント", { exact: true })
      .fill("新しい内容へのコメント");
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
    // Explicit confirmation and cancellation are distinct intentional actions beyond the duplicate-click guard.
    await page.waitForTimeout(750);
    await page
      .getByRole("button", { name: "自分の確認済みを取り消す", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText("新しい内容へのコメント", { exact: true }),
    ).toBeVisible();
    const thread = page.getByRole("article").filter({
      has: page.getByText("版が不明な過去コメント", { exact: true }),
    });
    await thread.getByLabel("返信", { exact: true }).fill("回別の確認返信");
    await thread.getByRole("button", { name: "返信", exact: true }).click();
    await expect(
      page.getByText("回別の確認返信", { exact: true }),
    ).toBeVisible();
    await chooseSelect(
      page.getByLabel("コメント・確認の共有先", { exact: true }),
      "review-p",
    );
    await expect(
      page.getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      }),
    ).toBeVisible();
    await page.locator(".personal-review-state").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `test-results/personal-review-${width}.png`,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto(base + "/#/studies/review-own");
    await expect(
      page.getByRole("button", {
        name: "この内容を確認しました（LGTM）",
        exact: true,
      }),
    ).toHaveCount(0);
  });
