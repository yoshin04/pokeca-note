import { test, expect } from "@playwright/test";
import { fictionalMetagame } from "../src/infrastructure/metagame/demoMetagame";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(base),
  "Local module injection only",
);
test("environment load failure, partial target failure and stale reload keep meaning and header", async ({
  page,
}) => {
  await page.goto(base);
  await page.evaluate((events) => {
    const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    state.metagame_events = events;
    state.metagame_imports = [
      { id: "success", status: "success", created_at: "2026-12-01T00:00:00Z" },
    ];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  }, fictionalMetagame());
  await page.reload();
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((u) => new URL(u).pathname === "/src/app/runtime.ts");
    if (!url) throw Error("runtime module not loaded");
    const { services } = await import(/* @vite-ignore */ url);
    const original = services.rpc;
    const faults = { snapshot: true, targets: false };
    (window as unknown as { metagameFaults: typeof faults }).metagameFaults =
      faults;
    services.rpc = (name: string, args: Record<string, unknown>) => {
      if (
        (name === "metagame_snapshot" && faults.snapshot) ||
        (name === "my_metagame_practice_targets" && faults.targets)
      )
        return Promise.reject(Error("fixture unavailable"));
      return original(name, args);
    };
  });
  await page.getByRole("button", { name: "環境", exact: true }).click();
  const f = page.getByRole("region", { name: "環境考察" });
  await expect(f.getByRole("alert")).toContainText(
    "環境データを取得できません",
  );
  await expect(f.locator(".metagame-rank")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /お知らせを開く/ }),
  ).toBeVisible();
  await page.evaluate(() => {
    const f = (
      window as unknown as {
        metagameFaults: { snapshot: boolean; targets: boolean };
      }
    ).metagameFaults;
    f.snapshot = false;
    f.targets = true;
  });
  await f.getByRole("button", { name: "再読込", exact: true }).click();
  await expect(f.locator(".metagame-rank")).toHaveCount(2);
  await expect(f.getByRole("alert")).toContainText(
    "練習候補の保存状態を取得できません",
  );
  await page.evaluate(() => {
    const f = (
      window as unknown as {
        metagameFaults: { snapshot: boolean; targets: boolean };
      }
    ).metagameFaults;
    f.snapshot = true;
    f.targets = false;
  });
  await f.getByRole("button", { name: "再読込", exact: true }).click();
  await expect(f).toContainText("最終成功の表示を保持しています");
  await expect(f.locator(".metagame-rank")).toHaveCount(2);
});
test("late environment response cannot replace a remounted newer view", async ({
  page,
}) => {
  await page.goto(base);
  await page.evaluate((events) => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.metagame_events = events;
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  }, fictionalMetagame());
  await page.reload();
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((u) => new URL(u).pathname === "/src/app/runtime.ts");
    if (!url) throw Error("missing module");
    const { services } = await import(/* @vite-ignore */ url);
    const original = services.rpc;
    let hold = true;
    const pending: (() => void)[] = [];
    (window as unknown as { allowNewMetagame: () => void }).allowNewMetagame =
      () => {
        hold = false;
      };
    (window as unknown as { releaseMetagame: () => void }).releaseMetagame =
      () => pending.forEach((fn) => fn());
    services.rpc = async (name: string, args: Record<string, unknown>) => {
      const value = await original(name, args);
      if (name === "metagame_snapshot" && hold)
        await new Promise<void>((resolve) => pending.push(resolve));
      return value;
    };
  });
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await expect(page.getByText("読込中…", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.evaluate(() => {
    (window as unknown as { allowNewMetagame: () => void }).allowNewMetagame();
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.metagame_events.forEach(
      (e: { data: { results: { family: string }[] } }) =>
        e.data.results.forEach((r) => (r.family = "新しい架空系統")),
    );
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await expect(page.locator(".metagame-rank")).toContainText("新しい架空系統");
  await page.evaluate(() =>
    (window as unknown as { releaseMetagame: () => void }).releaseMetagame(),
  );
  await expect(page.locator(".metagame-rank")).toContainText("新しい架空系統");
  await expect(page.locator(".metagame-rank")).not.toContainText(
    "架空ドラパルト",
  );
});

test("a truncated boundary never becomes a complete period share", async ({
  page,
}) => {
  await page.goto(base);
  await page.evaluate((events) => {
    const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    state.metagame_events = events;
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  }, fictionalMetagame());
  await page.reload();
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((u) => new URL(u).pathname === "/src/app/runtime.ts");
    if (!url) throw Error("missing runtime");
    const { services } = await import(/* @vite-ignore */ url);
    const original = services.rpc;
    services.rpc = async (name: string, args: Record<string, unknown>) => {
      const v = await original(name, args);
      return name === "metagame_snapshot"
        ? { ...v, events: v.events.slice(0, 1), truncated: true }
        : v;
    };
  });
  await page.getByRole("button", { name: "環境", exact: true }).click();
  const f = page.getByRole("region", { name: "環境考察" });
  await expect(f).toContainText("集計不可（表示上限外）");
  await expect(f.locator(".metagame-rank")).toHaveCount(0);
  await expect(
    f.getByRole("button", { name: "次回の練習に追加", exact: true }),
  ).toHaveCount(0);
});

test("acknowledged practice addition survives only the list refresh failing", async ({
  page,
}) => {
  await page.goto(base);
  await page.evaluate((events) => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.metagame_events = events;
    s.practices = [
      {
        id: "meta-practice",
        owner: "demo",
        title: "架空の次回練習",
        starts: new Date(Date.now() + 86400000).toISOString(),
        ends: new Date(Date.now() + 90000000).toISOString(),
        environment_id: s.settings[0].environment_id,
      },
    ];
    s.participants = [{ practice_id: "meta-practice", user_id: "demo" }];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  }, fictionalMetagame());
  await page.reload();
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((u) => new URL(u).pathname === "/src/app/runtime.ts");
    if (!url) throw Error("missing runtime");
    const { services } = await import(/* @vite-ignore */ url);
    const original = services.rpc;
    let saved = false;
    services.rpc = async (name: string, args: Record<string, unknown>) => {
      if (name === "my_metagame_practice_targets" && saved)
        throw Error("fixture list refresh failed");
      const result = await original(name, args);
      if (name === "add_metagame_practice_target") saved = true;
      return result;
    };
  });
  await page.getByRole("button", { name: "環境", exact: true }).click();
  const f = page.getByRole("region", { name: "環境考察" });
  await f
    .getByRole("button", { name: "次回の練習に追加", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "追加する", exact: true })
    .click();
  await expect(f.getByRole("alert")).toContainText("追加は完了しました");
  await expect(
    f.getByRole("button", { name: "追加を取り消す", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!)
          .metagame_practice_targets.length,
    ),
  ).toBe(1);
  await f.getByRole("button", { name: "追加を取り消す", exact: true }).click();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!)
          .metagame_practice_targets.length,
    ),
  ).toBe(0);
});
