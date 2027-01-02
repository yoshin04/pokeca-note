import { revealControl } from "./reveal-control";
import { chooseSelect } from "./choose-select";
import process from "node:process";
// Existing cross-screen flows explicitly discard unsaved form edits when navigating.
import { test, expect } from "@playwright/test";
const demoURL = process.env.POKECA_UI_URL || "http://127.0.0.1:5173";
test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept());
});
test.use({
  viewport: { width: 375, height: 812 },
  isMobile: true,
  hasTouch: true,
});
test("mobile demo creates, searches, reviews, reference-shares, and changes environment", async ({
  page,
}) => {
  await page.goto(`${demoURL}`);
  await expect(page.getByText("デモ · この端末内のみ")).toBeVisible();
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("序盤の検証");
  await page.locator(".tiptap").fill("手札干渉を受けた後の準備を比較する");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await page.getByLabel("コメント", { exact: true }).fill("次回検証したい");
  await page.getByRole("button", { name: "コメントを投稿" }).click();
  await expect(page.getByText("次回検証したい", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "解決", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "再開", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByLabel("キーワード・タグ").fill("手札干渉");
  await expect(page.getByRole("heading", { name: "序盤の検証" })).toBeVisible();
  await page.getByRole("button", { name: "練習", exact: true }).click();
  await page
    .getByRole("button", { name: "＋ 練習会を登録", exact: true })
    .click();
  await page.getByLabel("テーマ", { exact: true }).fill("週末練習");
  await page.getByLabel("場所", { exact: true }).fill("会議室");
  await page.getByLabel("開始（端末の時間帯）").fill("2026-12-19T18:00");
  await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T20:00");
  await page.getByRole("button", { name: "練習回を作成" }).click();
  await page
    .getByRole("button", { name: "カレンダーに追加", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "予定ファイルを保存（.ics）" }),
  ).toBeVisible();
  await page
    .getByRole("dialog", { name: "カレンダーに追加", exact: true })
    .getByRole("button", { name: "閉じる", exact: true })
    .click();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByRole("button", { name: "読む・コメント" }).click();
  await revealControl(
    page.getByRole("button", {
      includeHidden: true,
      name: "座学を参加者に共有",
    }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "座学を参加者に共有" })
    .click();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await expect(page.locator(".document-grid article")).toHaveCount(1);
  await page.getByRole("button", { name: "環境", exact: true }).click();
  await expect(page.getByText("H・I・J")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .locator("article")
    .filter({
      has: page.getByRole("heading", {
        name: "Hレギュ（本人指定） · 現行",
        exact: true,
      }),
    })
    .getByRole("button", { name: "この環境を複製して編集" })
    .click();
  await page.getByLabel("呼称", { exact: true }).fill("Z環境");
  await chooseSelect(
    page.getByRole("combobox", { name: "最新マーク", exact: true }),
    "Z",
  );
  await page.getByLabel("許可マーク（カンマ区切り）").fill("Y,Z");
  await page.getByLabel("開始", { exact: true }).fill("2027-01-01");
  await page.getByRole("button", { name: "履歴を保持して新規追加" }).click();
  await page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: "Z環境", exact: true }) })
    .getByRole("button", { name: "現行として選択" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Z環境 · 現行" }),
  ).toBeVisible();
  await expect(page.getByText("H・I・J")).toBeVisible();
  await page.screenshot({ path: "docs/mobile-demo.png", fullPage: true });
});
test("LAN HTTP demo works without secure-context randomUUID", async ({
  page,
}) => {
  test.skip(
    !process.env.POKECA_LAN_ORIGIN,
    "Set POKECA_LAN_ORIGIN for optional real LAN tests",
  );
  await page.goto(process.env.POKECA_LAN_ORIGIN!);
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("LAN実機用");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
});
test("mobile constructions, scene anchor boundary, reference deletion and cancellation", async ({
  page,
}) => {
  await page.goto(`${demoURL}`);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("pokeca-demo-v1")!);
    state.profiles.push({
      id: "guest-test",
      display_name: "取消確認ゲスト",
      role: "guest",
      status: "active",
    });
    localStorage.setItem("pokeca-demo-v1", JSON.stringify(state));
  });
  await page.reload();
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "ボムドラパ", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "練習", exact: true }).click();
  await page
    .getByRole("button", { name: "＋ 練習会を登録", exact: true })
    .click();
  await page.getByLabel("テーマ", { exact: true }).fill("画像付きの練習");
  await page.getByLabel("場所", { exact: true }).fill("会議室");
  await page.getByLabel("開始（端末の時間帯）").fill("2026-12-19T18:00");
  await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T20:00");
  await page.getByRole("button", { name: "練習回を作成" }).click();
  await page.getByRole("checkbox", { name: /取消確認ゲスト/ }).check();
  await page
    .getByRole("button", { name: "選択した1人を追加する", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "参加を取り消す" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("動画と対面の検証");
  await chooseSelect(
    page.getByRole("combobox", { name: "種類", exact: true }),
    "video",
  );
  await chooseSelect(
    page.getByRole("combobox", { name: "使用デッキ", exact: true }),
    { label: "ド ボムドラパ（ドラパルト）" },
  );
  await expect(page.locator("form[data-study-form] textarea")).toHaveCount(0);
  await page
    .getByRole("button", { name: "動画テンプレートを空本文へ挿入" })
    .click();
  await expect(page.locator(".tiptap")).toContainText("ゲーム1");
  await expect(
    page.getByRole("button", { name: "対面テンプレートを空本文へ挿入" }),
  ).toBeDisabled();
  await page.locator(".tiptap").fill(`ゲーム1・A視点・1ターン
有利不利、嫌な動きと対応
盤面を準備する`);
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await page.getByLabel("本文画像（保存前に選択できます）").setInputFiles({
    name: "pixel.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.locator(".tiptap img")).toBeVisible();
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await revealControl(page.getByLabel("引用（任意・空欄なら対象全体）"));
  await page.getByLabel("引用（任意・空欄なら対象全体）").fill("準備");
  await page
    .getByLabel("コメント", { exact: true })
    .fill("この場面の判断を比較");
  await page.getByRole("button", { name: "コメントを投稿" }).click();
  await expect(page.getByText("引用：準備", { exact: true })).toBeVisible();
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await page.locator(".tiptap").press("End");
  await page.locator(".tiptap").press("Enter");
  await page.locator(".tiptap").pressSequentially("本文を追記");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(
    page.getByText("対象変更・要確認：準備", { exact: true }),
  ).toBeVisible();
  await revealControl(
    page.getByRole("button", {
      includeHidden: true,
      name: "座学を参加者に共有",
    }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "座学を参加者に共有" })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await page.getByLabel("この元資料を削除する").check();
  await page.getByRole("button", { name: "元資料を削除", exact: true }).click();
  await expect(page.locator(".document-grid article")).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("pokeca-demo-v1")!).practice_studies,
    ),
  ).toHaveLength(0);
  await page.screenshot({
    path: "docs/mobile-shared-review.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "練習", exact: true }).click();
  await page.getByRole("button", { name: "詳細・参加者・座学" }).click();
  await page.getByRole("button", { name: "参加を取り消す" }).click();
  await expect(
    page.getByRole("button", { name: "参加を取り消す" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("legacy body merges once, preserves old reviews and supports standard/extra history", async ({
  page,
}) => {
  await page.goto(`${demoURL}`);
  await page.evaluate(() => {
    const env = "00000000-0000-0000-0000-000000000001";
    const metadata = {
      unpleasant: "旧独立項目の嫌な動き",
      response: "旧対応の記録",
      scenes: [
        {
          id: "scene-a",
          game: "2",
          player: "A",
          turn: "3",
          action: "旧ターンの準備",
          inference: "旧推測",
          alternative: "旧別案",
        },
      ],
    };
    localStorage.setItem(
      "pokeca-demo-v1",
      JSON.stringify({
        environments: [
          {
            id: env,
            name: "Hレギュ（本人指定）",
            format: "スタンダード",
            marks: ["H", "I", "J"],
            latest_mark: "J",
            starts: "2026-12-17",
          },
          {
            id: "new-standard",
            name: "新スタンダード",
            format: "スタンダード",
            marks: ["Y", "Z"],
            latest_mark: "Z",
            starts: "2027-01-01",
          },
        ],
        settings: [{ id: "true", environment_id: "new-standard" }],
        profiles: [{ id: "demo", role: "admin" }],
        documents: [
          {
            id: "legacy",
            owner: "demo",
            title: "過去の研究",
            scope: "private",
            kind: "video",
            environment_id: env,
            revision: 7,
            plain: "元本文",
            body: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "元本文" }],
                },
              ],
            },
            metadata,
          },
        ],
        threads: [
          {
            id: "old-thread",
            document_id: "legacy",
            author: "demo",
            scene_id: "scene-a",
            scene_context: { game: "2", player: "A", turn: "3" },
            anchor: {
              documentId: "legacy",
              revision: 7,
              from: 0,
              to: 6,
              quote: "旧ターンの準備",
              text: "旧ターンの準備\n旧推測\n旧別案\n",
            },
          },
        ],
        comments: [
          {
            id: "old-comment",
            thread_id: "old-thread",
            body: "元レビューを保持",
          },
        ],
      }),
    );
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "過去の研究" })).toBeVisible();
  await expect(
    page.getByText("スタンダード · Hレギュ（本人指定） · 過去環境"),
  ).toBeVisible();
  await page.getByLabel("キーワード・タグ").fill("ゲーム2");
  await expect(page.getByRole("heading", { name: "過去の研究" })).toBeVisible();
  await page.getByRole("button", { name: "読む・コメント" }).click();
  await expect(page.locator("form[data-study-form] textarea")).toHaveCount(0);
  await expect(page.locator(".tiptap")).toContainText("旧独立項目の嫌な動き");
  await expect(page.locator(".tiptap")).toContainText(
    "ゲーム2 · A視点 · 3ターン",
  );
  await expect(
    page.getByText("元レビューを保持", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/対象変更・要確認：旧ターン/)).toBeVisible();
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("pokeca-demo-v1")!).documents[0],
  );
  expect(saved.metadata.unifiedBodyVersion).toBe(1);
  expect(saved.metadata.scenes).toBeUndefined();
  const archived = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("pokeca-demo-v1")!).legacy_archives[0],
  );
  expect(archived.metadata.scenes[0].id).toBe("scene-a");
  expect(saved.plain).toContain("旧対応の記録");
  expect(saved.environment_id).toBe("00000000-0000-0000-0000-000000000001");
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByLabel("キーワード・タグ").fill("旧対応の記録");
  await expect(page.getByRole("heading", { name: "過去の研究" })).toBeVisible();
  await page.getByRole("button", { name: "読む・コメント" }).click();
  await expect(
    page.locator(".tiptap").getByRole("heading", { name: "旧項目からの記録" }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await expect(
    page.getByText("対象：新スタンダード", { exact: true }),
  ).toBeVisible();
  await chooseSelect(
    page.getByRole("combobox", { name: "対象形式", exact: true }),
    "エクストラ",
  );
  await page.getByLabel("タイトル", { exact: true }).fill("エクストラ研究");
  await page.locator(".tiptap").fill("自由な本文");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByLabel("キーワード・タグ").fill("");
  await expect(
    page.getByRole("heading", { name: "エクストラ研究" }),
  ).toHaveCount(0);
  await chooseSelect(
    page.getByRole("combobox", { name: "形式で絞り込み", exact: true }),
    "エクストラ",
  );
  await expect(
    page.getByRole("heading", { name: "エクストラ研究" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "過去の研究" })).toHaveCount(
    0,
  );
  await page.screenshot({ path: "docs/mobile-unified.png", fullPage: true });
});
test("practice theme preserves multiple lines and remains outside calendar exports", async ({
  page,
}) => {
  await page.goto(`${demoURL}`);
  await page.getByRole("button", { name: "練習", exact: true }).click();
  const theme = "調整練習\n非公開のテーマ詳細";
  await page
    .getByRole("button", { name: "＋ 練習会を登録", exact: true })
    .click();
  await page.getByLabel("テーマ", { exact: true }).fill(theme);
  await page.getByLabel("場所", { exact: true }).fill("会議室");
  await page.getByLabel("開始（端末の時間帯）").fill("2026-12-19T18:00");
  await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T20:00");
  await page.getByRole("button", { name: "練習回を作成" }).click();
  await expect(page.locator(".practice-theme")).toHaveText(theme);
  expect(
    await page.locator(".practice-theme").evaluate((e) => e.textContent),
  ).toBe(theme);
  await page.getByText("この練習回を編集", { exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "テーマ", exact: true }),
  ).toHaveValue(theme);
  const edited = theme + "\n次の検証";
  await page.getByRole("textbox", { name: "テーマ", exact: true }).fill(edited);
  await page.getByRole("button", { name: "練習回の変更を保存" }).click();
  await expect(page.locator(".practice-theme")).toHaveText(edited);
  await page.reload();
  await page.getByRole("button", { name: "練習", exact: true }).click();
  expect(
    await page.locator(".practice-theme").evaluate((e) => e.textContent),
  ).toBe(edited);
  await page.getByRole("button", { name: "詳細・参加者・座学" }).click();
  await page
    .getByRole("button", { name: "カレンダーに追加", exact: true })
    .click();
  const href = decodeURIComponent(
    (await page
      .getByRole("link", { name: "Googleカレンダーで開く" })
      .getAttribute("href")) ?? "",
  );
  expect(href).toContain("ポケカ練習会");
  expect(href).not.toContain("非公開");
  expect(href).not.toContain("調整練習");
});
