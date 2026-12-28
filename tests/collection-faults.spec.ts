import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(base),
  "Local service injection only",
);
test("collection status failure recovers and post-registration read failure does not repeat registration", async ({
  page,
}) => {
  await page.goto(base);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.metagame_events = [];
    s.metagame_imports = [];
    s.collection_runs = [];
    s.collection_candidates = [];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page.reload();
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((u) => new URL(u).pathname === "/src/app/runtime.ts");
    if (!url) throw Error("runtime missing");
    const { services } = await import(/* @vite-ignore */ url);
    const read = services.collection.status,
      confirm = services.collection.confirm;
    const faults = { read: true, confirmCalls: 0 };
    (
      window as unknown as { collectionFaults: typeof faults }
    ).collectionFaults = faults;
    services.collection.status = (...args: Parameters<typeof read>) =>
      faults.read
        ? Promise.reject(Error("状態を取得できません"))
        : read(...args);
    services.collection.confirm = async (
      ...args: Parameters<typeof confirm>
    ) => {
      faults.confirmCalls++;
      const result = await confirm(...args);
      faults.read = true;
      return result;
    };
  });
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await page.getByText("データ更新（管理者）", { exact: true }).click();
  const panel = page.getByRole("region", { name: "データ更新", exact: true });
  await expect(panel.getByRole("alert")).toContainText("状態を取得できません");
  await expect(panel).not.toContainText("登録 0件");
  await page.evaluate(() => {
    (
      window as unknown as { collectionFaults: { read: boolean } }
    ).collectionFaults.read = false;
  });
  await panel
    .getByRole("button", { name: "状態を再読込", exact: true })
    .click();
  await expect(panel).toContainText("実行履歴はありません");
  await panel.getByText("URLで取得予約", { exact: true }).click();
  await panel
    .getByLabel("大会ページURL")
    .fill("https://pokekameshi.com/cityleague20261227/");
  await panel.getByRole("button", { name: "取得を予約", exact: true }).click();
  await expect(panel.getByRole("checkbox")).toHaveCount(2);
  await panel.getByRole("checkbox").first().check();
  await panel
    .getByRole("button", { name: "確認して登録", exact: true })
    .click();
  await expect(panel).toContainText("登録は完了しました");
  await expect(panel.getByRole("alert")).toContainText("状態を取得できません");
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { collectionFaults: { confirmCalls: number } })
          .collectionFaults.confirmCalls,
    ),
  ).toBe(1);
  await page.evaluate(() => {
    (
      window as unknown as { collectionFaults: { read: boolean } }
    ).collectionFaults.read = false;
  });
  await panel
    .getByRole("button", { name: "状態を再読込", exact: true })
    .click();
  await expect(panel).toContainText("登録済み");
});
