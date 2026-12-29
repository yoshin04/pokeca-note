import { revealControl } from "./reveal-control";
import { test, expect } from "@playwright/test";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 1440])
  test(`explicit practice join, plan, reference submission and revocation ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      const environment = s.settings[0].environment_id;
      s.practices = [
        {
          id: "future-p",
          owner: "demo",
          title: "リンク検証の練習",
          starts: new Date(Date.now() + 86400000 * 2).toISOString(),
          ends: new Date(Date.now() + 86400000 * 3).toISOString(),
          environment_id: environment,
        },
      ];
      s.participants = [];
      s.practice_plans = [];
      s.practice_studies = [];
      s.practice_join_links = [];
      s.deck_types = [
        {
          id: "a",
          owner: null,
          family: "A",
          name: "使用A",
          environment_id: environment,
        },
        {
          id: "b",
          owner: null,
          family: "B",
          name: "対面B",
          environment_id: environment,
        },
      ];
      s.documents = [
        {
          id: "own-study",
          owner: "demo",
          title: "対応する座学",
          revision: 1,
          content_version: 1,
          kind: "matchup",
          scope: "private",
          environment_id: environment,
          metadata: {
            unifiedBodyVersion: 1,
            deckTypeVersion: 1,
            used_type: { id: "a" },
            opponent_type: { id: "b" },
          },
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
        },
      ];
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.goto(base + "/#/practices/future-p");
    await page.reload();
    await revealControl(page.getByLabel("公開用の案内名", { exact: true }));
    await page
      .getByLabel("公開用の案内名", { exact: true })
      .fill("公開用の週末練習");
    await page
      .getByRole("button", { name: "参加リンクを発行", exact: true })
      .click();
    const invite = await page
      .getByLabel("発行した参加リンク（この画面でのみ表示）")
      .inputValue();
    const token = new URL(invite).searchParams.get("practiceInvite")!;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await page.evaluate(
        (token) => localStorage.getItem("pokeca-demo-v1")!.includes(token),
        token,
      ),
    ).toBe(false);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.practices[0].owner = "other";
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.goto(invite);
    await expect(
      page.getByRole("heading", { name: "公開用の週末練習", exact: true }),
    ).toBeVisible();
    expect(page.url()).not.toContain("practiceInvite");
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).participants
            .length,
      ),
    ).toBe(0);
    await page
      .getByRole("button", { name: "この練習に参加する", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "自分の使用・対面デッキ予定",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).participants
            .length,
      ),
    ).toBe(1);
    const role = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).profiles[0].role,
    );
    expect(role).toBe("admin");
    await chooseSelect(page.getByLabel("使用デッキ予定", { exact: true }), "a");
    await chooseSelect(page.getByLabel("対面デッキ予定", { exact: true }), "b");
    await page
      .getByRole("button", { name: "予定を下書き保存", exact: true })
      .click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("pokeca-demo-v1")!)
              .practice_plans[0]?.status,
        ),
      )
      .toBe("draft");
    await page.getByRole("button", { name: "予定を提出", exact: true }).click();
    await expect(
      page.getByText("予定を提出済み", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "この使用・対面デッキに対応する座学を、この回へ提出してください。",
        { exact: true },
      ),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "座学を選んでこの回へ共有する",
        exact: true,
      })
      .click();
    await expect(page.locator(".document-grid")).toBeVisible();
    await page
      .getByRole("button", { name: "読む・コメント", exact: true })
      .click();
    await revealControl(
      page.getByRole("button", {
        includeHidden: true,
        name: "座学を参加者に共有",
        exact: true,
      }),
    );
    await page
      .getByRole("button", {
        includeHidden: true,
        name: "座学を参加者に共有",
        exact: true,
      })
      .click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("pokeca-demo-v1")!).practice_studies
              .length,
        ),
      )
      .toBe(1);
    await page.goto(base + "/#/practices/future-p");
    await expect(
      page.getByText("対応する座学をこの回へ提出済みです。", { exact: true }),
    ).toBeVisible();
    await chooseSelect(page.getByLabel("対面デッキ予定", { exact: true }), "a");
    await page.getByRole("button", { name: "予定を提出", exact: true }).click();
    await expect(
      page.getByText(
        "この使用・対面デッキに対応する座学を、この回へ提出してください。",
        { exact: true },
      ),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "予定を取り消す", exact: true })
      .click();
    await expect(
      page.getByText("予定を取消済み", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).participants
            .length,
      ),
    ).toBe(1);
    await page.goto(base + "/#/notifications");
    await expect(
      page.getByRole("button", { name: "参加予定を開く", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/practice-plan-${width}.png`,
      fullPage: true,
    });
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
      s.practice_join_links[0].revoked_at = new Date().toISOString();
      localStorage.setItem("pokeca-demo-v1", JSON.stringify(s));
    });
    await page.goto(invite);
    await expect(page.getByRole("alert")).toContainText(
      "練習リンクが無効・期限切れ・失効済みです",
    );
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!)
            .study_review_states?.length ?? 0,
      ),
    ).toBe(0);
  });
