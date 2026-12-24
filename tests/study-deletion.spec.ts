import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [375, 1440])
  test(`legacy copy deletion and failed retry ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const environment_id = state.settings[0].environment_id;
      state.documents = [false, true, true].map((snapshot, i) => ({
        id: `delete-fixture-${i}`,
        owner: "demo",
        revision: 1,
        title: ["残す原本", "削除する旧固定版", "残す別コピー"][i],
        kind: "video",
        scope: snapshot ? "practice" : "private",
        practice_id: snapshot ? "delete-practice" : null,
        environment_id,
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "独立した本文" }],
            },
          ],
        },
        plain: "独立した本文",
        metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        snapshot,
        published: true,
      }));
      state.practices = [
        {
          id: "delete-practice",
          owner: "demo",
          title: "固定版の共有先",
          environment_id,
          starts: "2020-01-01T10:00Z",
          ends: "2020-01-01T11:00Z",
        },
      ];
      state.participants = [
        { practice_id: "delete-practice", user_id: "demo" },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
    });
    await page.reload();
    await page
      .getByRole("button", { name: "すべての座学を見る", exact: true })
      .click();
    await page
      .getByText("削除する旧固定版", { exact: true })
      .locator("..")
      .getByRole("button", { name: "読む・レビュー" })
      .click();
    await page
      .getByRole("button", { name: "この座学を削除", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("独立したコピー");
    await expect(dialog).toContainText("固定版の共有先");
    await dialog.getByLabel("削除の影響を確認しました").check();
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      let fail = true;
      Storage.prototype.setItem = function (k, v) {
        if (k === "pokeca-demo-v1" && fail) {
          fail = false;
          throw Error("fixture failure");
        }
        return original.call(this, k, v);
      };
    });
    await dialog
      .getByRole("button", { name: "削除を確定", exact: true })
      .click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toBeChecked();
    await dialog
      .getByRole("button", { name: "削除を再試行", exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    const titles = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.map(
        (d: { title: string }) => d.title,
      ),
    );
    expect(titles).toEqual(["残す原本", "残す別コピー"]);
  });
