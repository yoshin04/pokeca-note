import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`visibility labels keep private, reference sharing, preparing and unsaved edits distinct ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const e = s.settings[0].environment_id;
      const base = {
        owner: "demo",
        kind: "video",
        scope: "private",
        published: true,
        revision: 1,
        content_version: 1,
        environment_id: e,
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "保存済みの本文" }],
            },
          ],
        },
        plain: "保存済みの本文",
        metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
      };
      s.documents = [
        { ...base, id: "visibility-private", title: "長いタイトル".repeat(14) },
        { ...base, id: "visibility-core", title: "コア公開", scope: "core" },
        { ...base, id: "visibility-shared", title: "回に共有する非公開原本" },
        {
          ...base,
          id: "visibility-preparing",
          title: "画像準備中のコピー",
          scope: "practice",
          practice_id: "visibility-p",
          snapshot: true,
          published: false,
        },
        {
          ...base,
          id: "other-preparing",
          owner: "someone",
          title: "他人の準備中は見せない",
          published: false,
        },
      ];
      s.practices = [
        {
          id: "visibility-p",
          owner: "demo",
          title: "共有先の練習",
          environment_id: e,
          starts: "2035-01-01T10:00Z",
          ends: "2035-01-01T11:00Z",
        },
      ];
      s.participants = [{ practice_id: "visibility-p", user_id: "demo" }];
      s.practice_studies = [
        {
          document_id: "visibility-shared",
          practice_id: "visibility-p",
          shared_by: "demo",
        },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await page.getByRole("button", { name: "自分の座学", exact: true }).click();
    await page
      .getByRole("button", { name: "すべての座学を見る", exact: true })
      .click();
    const card = (name: string) =>
      page
        .getByRole("article")
        .filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(
      card("長いタイトル".repeat(14)).getByLabel("公開状態"),
    ).toHaveText("自分のみ");
    await expect(card("コア公開").getByLabel("公開状態")).toContainText(
      "公開中",
    );
    await expect(
      card("回に共有する非公開原本").getByLabel("公開状態"),
    ).toHaveText("共有中練習参加者");
    await expect(card("画像準備中のコピー").getByLabel("公開状態")).toHaveText(
      "準備中自分のみ",
    );
    await expect(
      page.getByRole("heading", {
        name: "他人の準備中は見せない",
        exact: true,
      }),
    ).toHaveCount(0);
    await page.screenshot({
      path: `test-results/study-visibility-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await card("長いタイトル".repeat(14))
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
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
    await expect(page.getByLabel("公開状態")).toContainText("未保存");
    await chooseSelect(page.getByLabel("公開範囲", { exact: true }), "core");
    await expect(page.getByLabel("公開状態")).toHaveText(
      "未保存保存先：コアメンバー",
    );
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.find(
            (d: { id: string }) => d.id === "visibility-private",
          ).scope,
      ),
    ).toBe("private");
    await page.getByRole("button", { name: "保存する", exact: true }).click();
    await expect(page.getByLabel("公開状態")).toHaveText("公開中コアメンバー");
    await page
      .getByRole("button", { name: "座学ライブラリへ戻る", exact: true })
      .click();
    await card("回に共有する非公開原本")
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
        exact: true,
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
        exact: true,
      })
      .click();
    await expect(page.getByLabel("公開状態")).toHaveText("自分のみ");
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.find(
            (d: { id: string }) => d.id === "visibility-shared",
          ).scope,
      ),
    ).toBe("private");
  });
