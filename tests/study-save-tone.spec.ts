import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
// Fault injection uses Vite's existing module, never a production backend.
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(base),
  "Local module fixture only",
);
for (const width of [375, 1440]) {
  for (const next of [false, true]) {
    test(`saved content with attachment cleanup warning stays non-success ${width} next=${next}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base);
      await page.getByRole("button", { name: "＋ 座学を書く" }).click();
      await page
        .getByLabel("タイトル", { exact: true })
        .fill("画像回収警告の座学");
      await page.locator(".tiptap").fill("保存は成功し画像回収だけ未完了");
      await page.evaluate(async () => {
        const path = "/src/app/runtime.ts";
        const { services } = await import(path);
        services.images.cleanupPending = async () => {
          throw Error("fixture cleanup failure");
        };
      });
      if (next)
        await page.getByText("続けて座学を書く", { exact: true }).click();
      await page
        .getByRole("button", {
          name: next
            ? "下書き保存して次を書く"
            : /^(?:下書きとして保存|変更を保存)$/,
          exact: true,
        })
        .click();
      await expect(page.getByRole("status")).toContainText(
        next ? "未使用画像の回収は未完了" : "未使用画像の回収に失敗",
      );
      await expect(page.getByRole("status")).toHaveAttribute(
        "data-tone",
        "error",
      );
      if (next) {
        await expect(page.getByLabel("タイトル", { exact: true })).toHaveValue(
          "",
        );
        await expect(page.locator(".tiptap")).toBeEmpty();
      } else {
        await expect(
          page.getByRole("heading", {
            name: "画像回収警告の座学",
            exact: true,
          }),
        ).toBeVisible();
        await expect(page.locator(".tiptap")).toContainText(
          "保存は成功し画像回収だけ未完了",
        );
      }
      const saved = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.filter(
          (d: { title: string }) => d.title === "画像回収警告の座学",
        ),
      );
      expect(saved).toHaveLength(1);
      expect(saved[0].plain).toBe("保存は成功し画像回収だけ未完了");
    });
  }
  test(`next draft preparation failure keeps saved content and non-success tone ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    await page
      .getByLabel("タイトル", { exact: true })
      .fill("次の下書き準備失敗");
    await page.locator(".tiptap").fill("保存済み本文は失わない");
    await page.evaluate(async () => {
      const path = "/src/app/runtime.ts";
      const { services } = await import(path);
      const original = services.drafts.write;
      services.drafts.write = async (
        key: string,
        value: Record<string, unknown>,
      ) => {
        if (value.continuation) throw Error("fixture next draft failure");
        return original(key, value);
      };
    });
    await page.getByText("続けて座学を書く", { exact: true }).click();
    await page
      .getByRole("button", { name: "下書き保存して次を書く", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "次の下書きを準備できませんでした",
    );
    await expect(page.getByRole("status")).toHaveAttribute(
      "data-tone",
      "error",
    );
    await expect(
      page.getByRole("heading", { name: "次の下書き準備失敗", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".tiptap")).toContainText(
      "保存済み本文は失わない",
    );
    await expect(
      page.getByRole("button", { name: "下書き保存して次を書く", exact: true }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents.filter(
            (d: { title: string }) => d.title === "次の下書き準備失敗",
          ).length,
      ),
    ).toBe(1);
  });
}
