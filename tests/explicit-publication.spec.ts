import { test, expect } from "@playwright/test";
import { revealControl } from "./reveal-control";
import { chooseSelect } from "./choose-select";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
for (const width of [320, 375, 430, 1440])
  test(`explicit draft, publication confirmation and irreversible editing ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page
      .getByRole("button", { name: "＋ 座学を書く", exact: true })
      .click();
    await page
      .getByLabel("タイトル", { exact: true })
      .fill("明示保存した下書き");
    await page.locator(".tiptap").fill("公開前の本文");
    await expect(page.getByLabel("公開状態")).toContainText("未保存");
    await expect(page.locator("#study-publication-target")).toHaveText(
      "公開する場合の公開先：コアメンバー全員",
    );
    await page
      .getByRole("button", { name: "下書きとして保存", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "明示保存した下書き", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("公開状態")).toHaveText("下書き自分のみ");
    let stored = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
    );
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      publication_state: "draft",
      scope: "private",
      plain: "公開前の本文",
    });
    await page.getByRole("button", { name: "自分の座学", exact: true }).click();
    await chooseSelect(
      page.getByRole("combobox", { name: "表示対象", exact: true }),
      "drafts",
    );
    await expect(page.locator(".document-grid > article")).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "明示保存した下書き", exact: true }),
    ).toBeVisible();
    await page.goto(`${base}/#/studies/${stored[0].id}`);
    const edit = page.getByRole("button", {
      name: "この座学を編集",
      includeHidden: true,
    });
    await revealControl(edit);
    await edit.click();
    const publish = page.getByRole("button", { name: "公開する", exact: true });
    await publish.click();
    const confirmation = page.getByRole("dialog");
    await expect(confirmation).toContainText("公開先：コアメンバー全員");
    await expect(confirmation).toContainText("公開後は下書きに戻せません");
    await expect(
      confirmation.getByRole("button", { name: "キャンセル" }),
    ).toBeFocused();
    await page.screenshot({
      path: `/tmp/pokeca-item146-confirm-${width}.png`,
      fullPage: true,
    });
    await confirmation
      .getByRole("button", { name: "キャンセル" })
      .press("Enter");
    await expect(confirmation).not.toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents[0]
            .publication_state,
      ),
    ).toBe("draft");
    await publish.click();
    await confirmation
      .getByRole("button", { name: "公開する", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "明示保存した下書き", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("公開状態")).toHaveText("公開中コアメンバー");
    await page.screenshot({
      path: `/tmp/pokeca-item146-published-${width}.png`,
      fullPage: true,
    });
    await revealControl(edit);
    await edit.click();
    await expect(
      page.getByRole("button", { name: "下書きとして保存", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "下書き保存して次を書く", exact: true }),
    ).toHaveCount(0);
    await page.locator(".tiptap").fill("公開後の変更");
    await page.getByRole("button", { name: "変更を保存", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "明示保存した下書き", exact: true }),
    ).toBeVisible();
    stored = await page.evaluate(
      () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents,
    );
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      publication_state: "published",
      scope: "core",
      plain: "公開後の変更",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("guest selects one attended round and cannot publish without it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    state.profiles.find((p: { id: string }) => p.id === "demo").role = "guest";
    state.practices = [
      {
        id: "round-a",
        owner: "peer",
        title: "参加中の架空練習会",
        environment_id: state.environments[0].id,
        starts: "2099-01-01T00:00:00Z",
        ends: "2099-01-01T02:00:00Z",
      },
    ];
    state.participants = [];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  });
  await page.reload();
  await page
    .getByRole("button", { name: "＋ 座学を書く", exact: true })
    .click();
  await page.getByLabel("タイトル", { exact: true }).fill("ゲストの共有");
  await page.locator(".tiptap").fill("Aだけに共有する本文");
  await expect(
    page.getByRole("button", { name: "練習会に共有", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "下書きとして保存", exact: true }),
  ).toBeEnabled();
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    state.participants.push(
      { id: "seat", practice_id: "round-a", user_id: "demo" },
      { id: "peer-seat", practice_id: "round-a", user_id: "peer" },
    );
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  });
  await page.reload();
  await chooseSelect(
    page.getByLabel("共有する練習会", { exact: true }),
    "round-a",
  );
  await page.getByRole("button", { name: "練習会に共有", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("共有先：参加中の架空練習会");
  await page.screenshot({
    path: "/tmp/pokeca-item146-guest-confirm-375.png",
    fullPage: true,
  });
  await dialog
    .getByRole("button", { name: "練習会に共有", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "ゲストの共有", exact: true }),
  ).toBeVisible();
  const state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("pokeca-demo-v1")!),
  );
  expect(state.documents).toHaveLength(1);
  expect(state.documents[0]).toMatchObject({
    publication_state: "published",
    scope: "private",
  });
  expect(state.practice_studies).toHaveLength(1);
  expect(state.practice_studies[0].practice_id).toBe("round-a");
  await expect(page.getByLabel("公開状態")).toContainText("共有中");
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    state.practice_studies = [];
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  });
  await page.reload();
  await expect(page.getByLabel("公開状態")).toHaveText(
    "公開済み現在は自分のみ",
  );
});
