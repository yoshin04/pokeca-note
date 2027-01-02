import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 1440, 1920])
  test(`calendar choices preserve participation, download and require Google save ${width}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
        viewport: { width, height: 900 },
        timezoneId: "America/Los_Angeles",
      }),
      page = await context.newPage();
    await context.route("https://calendar.google.com/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<p>Isolated external calendar fixture; no authentication or save.</p>",
      }),
    );
    await page.addInitScript(() => {
      const w = window as unknown as {
        calendarURLs: string[];
        calendarRevocations: string[];
      };
      w.calendarURLs = [];
      w.calendarRevocations = [];
      const create = URL.createObjectURL.bind(URL),
        revoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (value) => {
        const url = create(value);
        w.calendarURLs.push(url);
        return url;
      };
      URL.revokeObjectURL = (url) => {
        w.calendarRevocations.push(url);
        revoke(url);
      };
    });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const env = s.settings[0].environment_id;
      s.practices = [
        {
          id: "calendar-jan4",
          owner: "demo",
          title: "架空の練習\n非公開のプラン",
          location: "仮会場,;\\\n" + "長い会場名".repeat(10),
          starts: "2027-01-04T09:00:00Z",
          ends: "2027-01-04T12:00:00Z",
          environment_id: env,
        },
        {
          id: "calendar-jan5",
          owner: "demo",
          title: "別の架空練習",
          location: "仮会場",
          starts: "2027-01-05T00:00:00Z",
          ends: "2027-01-05T12:00:00Z",
          environment_id: env,
        },
      ];
      s.participants = [{ practice_id: "calendar-jan4", user_id: "demo" }];
      s.practice_plans = [];
      s.practice_studies = [];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.goto(base + "/#/practices/calendar-jan4");
    await page.reload();
    await expect(page.locator(".practice-datetime")).toContainText("18:00");
    await expect(page.locator(".practice-datetime")).toContainText("21:00");
    await expect(page.locator(".practice-datetime")).toContainText(
      "Asia/Tokyo",
    );
    await expect(page.locator(".practice-personal-state")).toContainText(
      "参加中",
    );
    const before = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      return JSON.stringify([
        s.participants,
        s.practice_plans,
        s.practice_studies,
      ]);
    });
    const trigger = page.getByRole("button", {
      name: "カレンダーに追加",
      exact: true,
    });
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "カレンダーに追加",
      exact: true,
    });
    await expect(dialog).toContainText("自動同期はしていません");
    await page.clock.install();
    let downloads = 0;
    page.on("download", () => downloads++);
    const ready = page.waitForEvent("download");
    await dialog
      .getByRole("button", { name: "予定ファイルを保存（.ics）", exact: true })
      .evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
    const download = await ready;
    expect(download.suggestedFilename()).toBe(
      "pokeca-practice-20270104-calendar.ics",
    );
    const content = readFileSync((await download.path())!, "utf8");
    expect(content).toContain("DTSTART:20270104T090000Z");
    expect(content).toContain("DTEND:20270104T120000Z");
    expect(content).toContain("SUMMARY:ポケカ練習会");
    expect(content).not.toContain("非公開");
    expect(content).not.toContain("VALUE=DATE");
    expect(downloads).toBe(1);
    await expect(dialog.getByRole("status")).toContainText(
      "ダウンロードを開始",
    );
    expect(
      await page.evaluate(() => {
        const w = window as unknown as { calendarRevocations: string[] };
        return w.calendarRevocations.length;
      }),
    ).toBe(0);
    expect(
      await page.evaluate(async () => {
        const w = window as unknown as { calendarURLs: string[] };
        return (await fetch(w.calendarURLs.at(-1)!)).ok;
      }),
    ).toBe(true);
    await page.clock.fastForward(61000);
    expect(
      await page.evaluate(() => {
        const w = window as unknown as { calendarRevocations: string[] };
        return w.calendarRevocations.length;
      }),
    ).toBe(1);
    if (width === 375) {
      await page.evaluate(() => {
        const saved = URL.createObjectURL;
        const w = window as unknown as { restoreCalendarCreate: () => void };
        w.restoreCalendarCreate = () => {
          URL.createObjectURL = saved;
        };
        URL.createObjectURL = () => {
          throw Error("injected file preparation failure");
        };
      });
      await dialog
        .getByRole("button", {
          name: "予定ファイルを保存（.ics）",
          exact: true,
        })
        .click();
      await expect(dialog.getByRole("alert")).toContainText("準備できません");
      await expect(dialog.getByRole("status")).toHaveCount(0);
      await page.evaluate(() => {
        const w = window as unknown as { restoreCalendarCreate: () => void };
        w.restoreCalendarCreate();
      });
      await page.clock.fastForward(1001);
      const retry = page.waitForEvent("download");
      await dialog
        .getByRole("button", {
          name: "予定ファイルを保存（.ics）",
          exact: true,
        })
        .click();
      await retry;
      await expect(dialog.getByRole("status")).toContainText(
        "ダウンロードを開始",
      );
      await expect(dialog.getByRole("alert")).toHaveCount(0);
      await dialog.getByRole("button", { name: "閉じる", exact: true }).click();
      await trigger.click();
      await expect(dialog.getByRole("status")).toHaveCount(0);
      await expect(dialog.getByRole("alert")).toHaveCount(0);
    }
    let popups = 0;
    page.on("popup", () => popups++);
    const popupReady = page.waitForEvent("popup");
    await dialog.getByRole("link", { name: /Googleカレンダーで開く/ }).click();
    const popup = await popupReady;
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe(
      "20270104T090000Z/20270104T120000Z",
    );
    expect(url.searchParams.get("text")).toBe("ポケカ練習会");
    expect([...url.searchParams.keys()].sort()).toEqual([
      "action",
      "dates",
      "location",
      "text",
    ]);
    await popup.close();
    await dialog
      .getByRole("link", { name: /Googleカレンダーで開く/ })
      .evaluate((link: HTMLAnchorElement) => {
        link.click();
        link.click();
      });
    expect(popups).toBe(1);
    await expect(dialog.getByRole("status")).toContainText("保存してください");
    await expect(dialog.getByRole("status")).toContainText(
      "保存済みかは確認できません",
    );
    await page.screenshot({
      path: `/tmp/pokeca-item167-calendar-${width}.png`,
    });
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    expect(
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
        return JSON.stringify([
          s.participants,
          s.practice_plans,
          s.practice_studies,
        ]);
      }),
    ).toBe(before);
    await page.goto(base + "/#/practices/calendar-jan5");
    await expect(page.locator(".practice-datetime")).toContainText("09:00");
    await expect(page.locator(".practice-datetime")).toContainText("21:00");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await context.close();
  });
