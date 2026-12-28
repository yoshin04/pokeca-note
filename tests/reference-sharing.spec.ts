import { revealControl } from "./reveal-control";
import { openConversationContext } from "./conversation-context";
import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [375, 1440]) {
  test(`reference share repeated clicks, source edit, unshare, safe delete ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const environment_id = state.settings[0].environment_id;
      state.documents = [
        {
          id: "original-fixture",
          owner: "demo",
          revision: 1,
          title: "参照共有の原本",
          kind: "video",
          scope: "private",
          environment_id,
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "共有前の本文" }],
              },
            ],
          },
          plain: "共有前の本文",
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        },
      ];
      state.practices = [
        {
          id: "practice-fixture",
          owner: "demo",
          title: "終了済みの練習",
          starts: "2020-01-01T10:00:00Z",
          ends: "2020-01-01T11:00:00Z",
          environment_id,
        },
      ];
      state.participants = [
        { practice_id: "practice-fixture", user_id: "demo" },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    });
    await page.reload();
    await page
      .getByRole("button", { name: "すべての座学を見る", exact: true })
      .click();
    await page.getByRole("button", { name: "読む・コメント" }).click();
    const share = page.getByRole("button", {
      includeHidden: true,
      name: "座学を参加者に共有",
      exact: true,
    });
    await revealControl(share);
    await share.evaluate((b) => {
      b.click();
      b.click();
      b.click();
    });
    await expect(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      }),
    ).toBeVisible();
    await share.click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("pokeca-demo-v1")!).practice_studies
              .length,
        ),
      )
      .toBe(1);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.length,
      ),
    ).toBe(1);
    await revealControl(
      page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
    );
    await page
      .getByRole("button", { includeHidden: true, name: "この座学を編集" })
      .click();
    await page.locator(".tiptap").fill("原本編集が共有先へ反映される");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await page.getByRole("button", { name: "練習", exact: true }).click();
    await page.getByRole("button", { name: "詳細・参加者・座学" }).click();
    await page
      .getByRole("button", { name: "参照共有の原本（原本・最新）" })
      .click();
    await expect(page.locator(".tiptap")).toContainText(
      "原本編集が共有先へ反映される",
    );
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await openConversationContext(page, "practice-fixture");
    await page
      .getByLabel("コメント", { exact: true })
      .fill("この練習回のレビュー");
    await page.getByRole("button", { name: "コメントを投稿" }).click();
    await expect(
      page.getByText("この練習回のレビュー", { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/reference-${width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width < 1000)
      await page
        .getByRole("button", { name: "本文へ戻る", exact: true })
        .click();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      })
      .click();
    await expect(
      page.getByRole("button", {
        includeHidden: true,
        name: "この回の共有を解除（原本は残す）",
      }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.length,
      ),
    ).toBe(1);
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("参照共有の原本");
    await expect(dialog.getByRole("button", { name: "確定" })).toBeEnabled();
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(dialog).not.toBeVisible();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      })
      .click();
    await dialog.press("Enter");
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `test-results/delete-${width}.png` });
    await dialog.getByRole("button", { name: "確定", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "参照共有の原本", exact: true }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.length,
      ),
    ).toBe(0);
  });
}
