import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`notification read state is separate from LGTM ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const d = {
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
        { ...d, id: "other", owner: "someone", title: "他の人の座学" },
        { ...d, id: "own", owner: "demo", title: "自分の座学" },
      ];
      s.threads = [{ id: "incoming", document_id: "own", author: "someone" }];
      s.comments = [
        {
          id: "new-comment",
          thread_id: "incoming",
          author: "someone",
          body: "新しいコメント",
        },
      ];
      s.study_notifications = [
        {
          id: "event",
          recipient: "demo",
          document_id: "own",
          thread_id: "incoming",
          comment_id: "new-comment",
          kind: "comment",
          created_at: "2026-12-25T00:00:00Z",
          read_at: null,
        },
      ];
      s.study_review_states = [
        {
          id: "old",
          document_id: "other",
          user_id: "demo",
          practice_id: null,
          content_version: 1,
          method: "comment",
        },
      ];
      s.documents.push({
        ...d,
        id: "private-other",
        owner: "private-owner",
        title: "他人だけの非公開座学",
        scope: "private",
      });
      s.threads.push({
        id: "private-thread",
        document_id: "private-other",
        author: "private-owner",
      });
      s.comments.push({
        id: "private-comment",
        thread_id: "private-thread",
        author: "private-owner",
        body: "非公開",
      });
      s.study_notifications.push({
        id: "private-event",
        recipient: "private-owner",
        document_id: "private-other",
        thread_id: "private-thread",
        comment_id: "private-comment",
        kind: "comment",
        created_at: "2026-12-25T00:00:00Z",
        read_at: null,
      });
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.reload();
    await expect(
      page
        .getByRole("button", { name: /^お知らせを開く/, exact: true })
        .locator(".notification-count"),
    ).toHaveText("1");
    await page.getByRole("button", { name: "プロフィールメニュー" }).click();
    await page.getByRole("button", { name: "お知らせ", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "確認待ちの座学", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("他人だけの非公開座学", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "他の人の座学", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("自分の座学：コメントが届きました", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "既読にする", exact: true }).click();
    await expect(
      page.getByText("表示するお知らせはありません。", { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("button", { name: /^お知らせを開く/, exact: true })
        .locator(".notification-count"),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "他の人の座学", exact: true }),
    ).toBeVisible();
    await page.getByLabel("未読のお知らせだけ").uncheck();
    await page.getByRole("button", { name: "未読に戻す", exact: true }).click();
    await page
      .locator('section[aria-labelledby="lgtm-queue-title"]')
      .getByRole("button", { name: "座学を開く", exact: true })
      .click();
    if (width < 1000)
      await page
        .getByRole("button", { name: "コメントを開く", exact: true })
        .click();
    await page
      .getByLabel("コメント", { exact: true })
      .fill("コメントだけではLGTMしない");
    await page
      .getByRole("button", { name: "コメントを投稿", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "確認しました",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "確認しました",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: "確認を取り消す",
        exact: true,
      }),
    ).toBeVisible();
    await page.goto(base + "/#/notifications");
    await expect(
      page.getByText("確認待ちの座学はありません。", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "既読にする", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/notifications-${width}.png`,
      fullPage: true,
    });
  });

test("notification UI pages beyond read history and stays consistent across new arrivals and filters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(base);
  const latest = "ffffffff-0000-4000-8000-000000000001",
    concurrent = "ffffffff-0000-4000-8000-000000000002";
  await page.evaluate(
    ({ latest }) => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.documents = [
        {
          id: "own",
          owner: "demo",
          title: "大量通知の座学",
          scope: "private",
          environment_id: s.settings[0].environment_id,
        },
      ];
      s.threads = [{ id: "thread", document_id: "own", author: "other" }];
      const event = (
        id: string,
        created_at: string,
        read_at: string | null,
      ) => ({
        id,
        recipient: "demo",
        document_id: "own",
        thread_id: "thread",
        comment_id: id,
        kind: "comment",
        created_at,
        read_at,
      });
      s.study_notifications = [
        ...Array.from({ length: 1000 }, (_, i) =>
          event(
            `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
            "2020-01-01T00:00:00.000000Z",
            "2020-01-02T00:00:00Z",
          ),
        ),
        event(latest, "2031-01-01T00:00:00.000001Z", null),
      ];
      s.comments = [];
      s.study_review_states = [];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    },
    { latest },
  );
  await page.reload();
  await page.getByRole("button", { name: "プロフィールメニュー" }).click();
  await page.getByRole("button", { name: "お知らせ", exact: true }).click();
  await expect(page.getByText("1件を表示", { exact: true })).toBeVisible();
  await expect(page.locator(`#notification-${latest}`)).toBeVisible();
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.study_notifications.push(
      ...Array.from({ length: 120 }, (_, i) => ({
        id: `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        recipient: "demo",
        document_id: "own",
        thread_id: "thread",
        comment_id: `comment-${i}`,
        kind: "reply",
        created_at: "2030-01-01T00:00:00.123456Z",
        read_at: null,
      })),
    );
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page
    .getByRole("button", { name: "お知らせを更新", exact: true })
    .click();
  await expect(page.getByText("50件を表示", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("button", { name: /^お知らせを開く/, exact: true })
      .locator(".notification-count"),
  ).toHaveText("99+");
  await page.evaluate(
    ({ concurrent }) => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.study_notifications.push({
        id: concurrent,
        recipient: "demo",
        document_id: "own",
        thread_id: "thread",
        comment_id: "concurrent",
        kind: "comment",
        created_at: "2032-01-01T00:00:00.000001Z",
        read_at: null,
      });
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    },
    { concurrent },
  );
  await page
    .getByRole("button", { name: "さらにお知らせを読み込む", exact: true })
    .dblclick();
  await expect(page.getByText("100件を表示", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "さらにお知らせを読み込む", exact: true })
    .click();
  await expect(page.getByText("121件を表示", { exact: true })).toBeVisible();
  await expect(page.locator(`#notification-${concurrent}`)).toHaveCount(0);
  expect(
    new Set(
      await page
        .locator('[id^="notification-"]')
        .evaluateAll((elements) => elements.map((e) => e.id)),
    ).size,
  ).toBe(121);
  await page
    .getByRole("button", { name: "お知らせを更新", exact: true })
    .click();
  await expect(page.locator(`#notification-${concurrent}`)).toBeVisible();
  await expect(page.getByText("50件を表示", { exact: true })).toBeVisible();
  await page
    .locator(`#notification-${latest}`)
    .getByRole("button", { name: "既読にする", exact: true })
    .click();
  await expect(page.locator(`#notification-${latest}`)).toHaveCount(0);
  await page.getByLabel("未読のお知らせだけ").uncheck();
  await expect(
    page
      .locator(`#notification-${latest}`)
      .getByRole("button", { name: "未読に戻す", exact: true }),
  ).toBeVisible();
  await page
    .locator(`#notification-${latest}`)
    .getByRole("button", { name: "未読に戻す", exact: true })
    .click();
  await page.getByLabel("未読のお知らせだけ").check();
  await expect(
    page
      .locator(`#notification-${latest}`)
      .getByRole("button", { name: "既読にする", exact: true }),
  ).toBeVisible();
});

test("notification opens its exact comment beyond the global comments limit and survives refresh", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(base);
  const target = "ffffffff-0000-4000-8000-000000000099";
  await page.evaluate(
    ({ target }) => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const text = "通知の引用箇所";
      s.documents = [
        {
          id: "notice-doc",
          owner: "demo",
          title: "通知の会話",
          scope: "private",
          kind: "video",
          revision: 1,
          content_version: 1,
          environment_id: s.settings[0].environment_id,
          plain: text,
          body: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text }] }],
          },
          metadata: { unifiedBodyVersion: 1, deckTypeVersion: 1 },
        },
      ];
      s.threads = [
        {
          id: "notice-thread",
          document_id: "notice-doc",
          author: "other",
          resolved: true,
          anchor: {
            documentId: "notice-doc",
            revision: 1,
            text,
            quote: text,
            from: 0,
            to: Array.from(text).length,
          },
        },
      ];
      s.comments = [
        ...Array.from({ length: 1000 }, (_, i) => ({
          id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          thread_id: "notice-thread",
          author: "other",
          body: "過去のコメント",
        })),
        {
          id: target,
          thread_id: "notice-thread",
          author: "other",
          body: "通知された最新のコメント",
        },
      ];
      s.study_notifications = [
        {
          id: "notice-event",
          recipient: "demo",
          document_id: "notice-doc",
          thread_id: "notice-thread",
          comment_id: target,
          kind: "comment",
          created_at: "2030-01-01T00:00:00Z",
          read_at: null,
        },
      ];
      s.study_review_states = [];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    },
    { target },
  );
  await page.reload();
  await page.getByRole("button", { name: "プロフィールメニュー" }).click();
  await page.getByRole("button", { name: "お知らせ", exact: true }).click();
  await page.getByRole("button", { name: "座学を開く", exact: true }).click();
  const comment = page.locator(`#comment-${target}`);
  await expect(comment).toBeFocused();
  await expect(comment).toBeInViewport();
  await expect(comment).toHaveText("通知された最新のコメント");
  await expect(
    page.getByText("この会話は解決済みです。", { exact: false }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => CSS.highlights.has("review-target")))
    .toBe(true);
  await page
    .getByRole("button", {
      name: "この会話のほかのコメントを読み込む",
      exact: true,
    })
    .click();
  await expect
    .poll(() => page.locator('[id^="comment-"]').count())
    .toBeGreaterThan(60);
  await page
    .getByRole("button", { name: "この会話を更新", exact: true })
    .click();
  await expect(comment).toBeVisible();
  await revealControl(page.getByLabel("返信", { exact: true }));
  await page.getByLabel("返信", { exact: true }).fill("会話の更新後も残る返信");
  await page.getByRole("button", { name: "返信", exact: true }).click();
  await expect(
    page.getByText("会話の更新後も残る返信", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "この会話を更新", exact: true })
    .click();
  await expect(
    page.getByText("会話の更新後も残る返信", { exact: true }),
  ).toBeVisible();
  await page.evaluate(
    ({ target }) => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.comments = s.comments.filter((c: { id: string }) => c.id !== target);
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    },
    { target },
  );
  await page
    .getByRole("button", { name: "この会話を更新", exact: true })
    .click();
  await expect(
    page.getByText(
      "通知のコメントは削除されています。現在読める会話を表示します。",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(comment).toHaveCount(0);
  await expect(page.locator("#notification-comment-deleted")).toBeFocused();
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    s.threads = [];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
  });
  await page
    .getByRole("button", { name: "この会話を更新", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({
      hasText: "通知先の会話が削除されたか、閲覧できなくなりました。",
    }),
  ).toBeFocused();
});

for (const width of [320, 375, 430, 1440])
  test(`notification shortcut is visible without the account menu ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page
      .getByRole("button", { name: /^お知らせを開く/, exact: true })
      .click();
    await expect(page).toHaveURL(/#\/notifications$/);
    await expect(
      page.getByRole("heading", { name: "確認待ちの座学", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".page-title-row section")).toHaveCount(0);
    await page.goBack();
    await expect(
      page.getByRole("button", { name: /^お知らせを開く/, exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /^お知らせを開く/, exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "確認待ちの座学", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/notification-shortcut-${width}.png`,
      fullPage: true,
    });
  });

test("notification count failures keep the shortcut usable and never show a false zero", async ({
  page,
}) => {
  test.skip(
    !/^http:\/\/(localhost|127\.0\.0\.1):/.test(base),
    "Local module fault fixture only",
  );
  await page.goto(base);
  await page.evaluate(async () => {
    const path = "/src/app/runtime.ts";
    const { services } = await import(path);
    services.unreadNotificationCount = () =>
      new Promise<number>((resolve) => {
        setTimeout(() => resolve(0), 700);
      });
    window.dispatchEvent(new Event("focus"));
  });
  const shortcut = page.getByRole("button", {
    name: /^お知らせを開く/,
    exact: true,
  });
  await expect(shortcut.locator(".notification-count")).toHaveCount(0);
  await expect(shortcut).toHaveAccessibleName(/取得中/);
  await expect(shortcut).toBeEnabled();
  await page.evaluate(async () => {
    const path = "/src/app/runtime.ts";
    const { services } = await import(path);
    services.studyNotifications = async () => {
      throw Error("fixture notification count failure");
    };
    services.unreadNotificationCount = async () => {
      throw Error("fixture notification count failure");
    };
    window.dispatchEvent(new Event("focus"));
  });
  await expect(shortcut.locator(".notification-count")).toHaveCount(0);
  await expect(shortcut).toHaveAccessibleName(/取得できません/);
  await shortcut.click();
  await expect(
    page.getByRole("heading", { name: "確認待ちの座学", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "fixture notification count failure",
  );
  await expect(
    page.getByText("表示するお知らせはありません。", { exact: true }),
  ).toHaveCount(0);
});

for (const width of [320, 375, 430, 1440])
  test(`capped unread badge keeps a one-row header ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    const button = page.getByRole("button", {
        name: /^お知らせを開く/,
        exact: true,
      }),
      badge = button.locator(".notification-count");
    // The public fictional demo may initially contain a notification; normalize only this test browser.
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.study_notifications = [];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
      window.dispatchEvent(new Event("focus"));
    });
    await expect(badge).toHaveCount(0);
    await expect(button.locator("svg")).toHaveCount(1);
    await expect(button.locator("svg")).toHaveClass(/lucide-bell/);
    await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(button).toHaveCSS("border-width", "0px");
    await expect(button).toHaveCSS("box-shadow", "none");
    await expect(button).not.toContainText("お知らせ");
    await expect(button).not.toContainText("🔔");
    const initialButton = await button.boundingBox();
    expect(initialButton!.width).toBe(48);
    expect(initialButton!.height).toBe(48);
    await page.screenshot({ path: `test-results/bell-overlay-${width}-0.png` });
    const before = await page.locator(".app-header").boundingBox();
    const sameHeight = async () => {
      const after = await page.locator(".app-header").boundingBox();
      expect(after!.height).toBe(before!.height);
      expect(after!.height).toBeLessThanOrEqual(70);
    };
    for (const total of [1, 5, 9, 10, 50, 99, 100, 1000]) {
      await page.evaluate((total) => {
        const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
        const d = {
          id: "badge-own",
          owner: "demo",
          title: "バッジの架空資料",
          scope: "private",
          published: true,
        };
        s.documents = [d];
        s.threads = [
          { id: "badge-thread", document_id: d.id, author: "someone" },
        ];
        s.comments = [];
        s.study_notifications = Array.from({ length: total }, (_, i) => ({
          id: `b0000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          recipient: "demo",
          document_id: d.id,
          thread_id: "badge-thread",
          comment_id: `badge-comment-${i}`,
          kind: "comment",
          created_at: "2035-01-01T00:00:00Z",
          read_at: null,
        }));
        localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
        window.dispatchEvent(new Event("focus"));
      }, total);
      await expect(badge).toHaveText(total >= 100 ? "99+" : String(total));
      await sameHeight();
      const bounds = await badge.boundingBox();
      const icon = await button.locator("svg").boundingBox();
      expect(await button.boundingBox()).toEqual(initialButton);
      expect(bounds!.x + bounds!.width / 2).toBeGreaterThan(
        icon!.x + icon!.width / 2,
      );
      expect(bounds!.y).toBeLessThan(icon!.y);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
        initialButton!.x + 48,
      );
      expect(bounds!.width).toBeLessThanOrEqual(32);
      expect(bounds!.height).toBe(18);
      await expect(badge).toHaveCSS("background-color", "rgb(211, 47, 47)");
      await expect(badge).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(button).toHaveAccessibleName(
        total >= 100 ? /100件以上/ : new RegExp(`${total}件`),
      );
      await page.screenshot({
        path: `test-results/bell-overlay-${width}-${total}.png`,
      });
    }
    await button.focus();
    await expect(button).toBeFocused();
    await button.press("Enter");
    await expect(page).toHaveURL(/#\/notifications$/);
    await page.goBack();
    const box = await button.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(width <= 600 ? 48 : 44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/bell-capped-header-${width}.png`,
      fullPage: true,
    });
    if (/^http:\/\/(localhost|127\.0\.0\.1):/.test(base)) {
      await page.evaluate(async () => {
        const path = "/src/app/runtime.ts";
        const { services } = await import(path);
        services.unreadNotificationCount = () => new Promise<number>(() => {});
        window.dispatchEvent(new Event("focus"));
      });
      await expect(badge).toHaveCount(0);
      await expect(button).toHaveAccessibleName(/取得中/);
      await sameHeight();
      await expect(button).toBeEnabled();
      await page.evaluate(async () => {
        const path = "/src/app/runtime.ts";
        const { services } = await import(path);
        services.unreadNotificationCount = async () => {
          throw Error("fixture count failure");
        };
        window.dispatchEvent(new Event("focus"));
      });
      await expect(badge).toHaveCount(0);
      await expect(button).toHaveAccessibleName(/取得できません/);
      await sameHeight();
      await expect(button).toBeEnabled();
    }
  });

test("unread count ignores late refresh responses and recovers without a false zero", async ({
  page,
}) => {
  test.skip(
    !/^http:\/\/(localhost|127\.0\.0\.1):/.test(base),
    "Local module fault fixture only",
  );
  await page.goto(base);
  await expect(
    page.getByRole("button", { name: /^お知らせを開く/ }),
  ).toHaveAccessibleName(/\d+件/);
  await page.evaluate(async () => {
    const { services } = await import("/src/app/runtime.ts");
    const w = window as unknown as { countResolvers: ((n: number) => void)[] };
    w.countResolvers = [];
    services.unreadNotificationCount = () =>
      new Promise<number>((resolve) => w.countResolvers.push(resolve));
    window.dispatchEvent(new Event("focus"));
  });
  const bell = page.getByRole("button", { name: /^お知らせを開く/ }),
    badge = bell.locator(".notification-count");
  await expect(bell).toHaveAccessibleName(/取得中/);
  await expect(badge).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { countResolvers: unknown[] }).countResolvers
            .length,
      ),
    )
    .toBeGreaterThanOrEqual(2);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.evaluate(() =>
    (
      window as unknown as { countResolvers: ((n: number) => void)[] }
    ).countResolvers.at(-1)!(5),
  );
  await expect(badge).toHaveText("5");
  await page.evaluate(() =>
    (
      window as unknown as { countResolvers: ((n: number) => void)[] }
    ).countResolvers
      .slice(0, -1)
      .forEach((resolve) => resolve(99)),
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
  await expect(badge).toHaveText("5");
  await page.evaluate(async () => {
    const { services } = await import("/src/app/runtime.ts");
    services.unreadNotificationCount = async () => {
      throw Error("count failed");
    };
    window.dispatchEvent(new Event("focus"));
  });
  await expect(bell).toHaveAccessibleName(/取得できません/);
  await expect(badge).toHaveCount(0);
  await bell.click();
  await expect(page.getByRole("alert")).toHaveText(
    "未読件数を取得できませんでした。お知らせを更新して再試行してください。",
  );
  await page.evaluate(async () => {
    const { services } = await import("/src/app/runtime.ts");
    services.unreadNotificationCount = async () => 1;
    window.dispatchEvent(new Event("focus"));
  });
  await expect(badge).toHaveText("1");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
