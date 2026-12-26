import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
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
    const card = page.getByRole("article").filter({
      has: page.getByRole("heading", {
        name: "削除する旧固定版",
        exact: true,
      }),
    });
    await revealControl(
      card.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    );
    await card
      .getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: "キャンセル", exact: true }),
    ).toBeFocused();
    await dialog
      .getByRole("button", { name: "キャンセル", exact: true })
      .click();
    await expect(
      card.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    ).toBeFocused();
    await revealControl(
      card.getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      }),
    );
    await card
      .getByRole("button", {
        includeHidden: true,
        name: "この座学を削除",
        exact: true,
      })
      .click();
    await expect(dialog).toContainText("元の座学や他のコピーは残ります。");
    await dialog.getByRole("button", { name: "確定", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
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
    await dialog.getByRole("button", { name: "確定", exact: true }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByRole("button", { name: "確定", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator(".result-count")).toBeFocused();
    await expect(page.locator(".result-count")).toContainText("2件の座学");
    const titles = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.map(
        (d: { title: string }) => d.title,
      ),
    );
    expect(titles).toEqual(["残す原本", "残す別コピー"]);
  });

for (const width of [320, 375, 1440])
  for (const shared of [false, true])
    test(`list owner boundary and source impact ${width} shared=${shared}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base);
      await page.emulateMedia({ colorScheme: "dark" });
      await page.evaluate((shared) => {
        const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
        const template = {
          revision: 1,
          kind: "video",
          environment_id: state.settings[0].environment_id,
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "削除試験の本文" }],
              },
            ],
          },
          plain: "削除試験の本文",
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        };
        state.documents = [
          {
            ...template,
            id: "own-source",
            owner: "demo",
            title: "長いタイトル".repeat(30),
            snapshot: false,
            scope: shared ? "core" : "private",
            published: true,
          },
          {
            ...template,
            id: "other-source",
            owner: "someone-else",
            title: "他人の原本",
            snapshot: false,
            scope: "core",
            published: true,
          },
        ];
        state.practices = [
          { id: "list-practice", title: "参照共有の練習回", owner: "demo" },
        ];
        state.practice_studies = shared
          ? [{ document_id: "own-source", practice_id: "list-practice" }]
          : [];
        localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
      }, shared);
      await page.reload();
      await page
        .getByRole("button", { name: "すべての座学を見る", exact: true })
        .click();
      const own = page.getByRole("article").filter({
        has: page.getByRole("heading", {
          name: "長いタイトル".repeat(30),
          exact: true,
        }),
      });
      const other = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "他人の原本", exact: true }),
      });
      await expect(
        other.getByRole("button", {
          includeHidden: true,
          name: "この座学を削除",
          exact: true,
        }),
      ).toHaveCount(0);
      await revealControl(
        own.getByRole("button", {
          includeHidden: true,
          name: "この座学を削除",
          exact: true,
        }),
      );
      await own
        .getByRole("button", {
          includeHidden: true,
          name: "この座学を削除",
          exact: true,
        })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("対象：" + "長いタイトル".repeat(30));
      await expect(dialog).toContainText("コメントや画像も削除されます。");
      if (shared)
        await expect(dialog).toContainText("共有先からも見られなくなります。");
      else
        await expect(dialog).not.toContainText(
          "共有先からも見られなくなります。",
        );
      await expect(dialog.getByRole("checkbox")).toHaveCount(0);
      await expect(
        dialog.getByRole("button", { name: "確定", exact: true }),
      ).toHaveCSS("background-color", "rgb(180, 35, 35)");
      await expect(
        dialog.getByRole("button", { name: "キャンセル", exact: true }),
      ).toBeFocused();
      await page.screenshot({
        path: `test-results/library-delete-${width}-${shared}.png`,
        fullPage: true,
      });
      await page.keyboard.press("Escape");
      await expect(
        own.getByRole("button", {
          includeHidden: true,
          name: "この座学を削除",
          exact: true,
        }),
      ).toBeFocused();
      await revealControl(
        own.getByRole("button", {
          includeHidden: true,
          name: "この座学を削除",
          exact: true,
        }),
      );
      await own
        .getByRole("button", {
          includeHidden: true,
          name: "この座学を削除",
          exact: true,
        })
        .click();
      await dialog
        .getByRole("button", { name: "確定", exact: true })
        .dblclick();
      await expect(own).toHaveCount(0);
      await expect(other).toBeVisible();
      await expect(page.locator(".result-count")).toContainText("1件の座学");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    });
