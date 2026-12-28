import { revealControl } from "./reveal-control";
import { chooseSelect, choosePokemon } from "./choose-select";
// Existing cross-screen flows explicitly discard unsaved form edits when navigating.
import { test, expect } from "@playwright/test";
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  // Test-only public fixture source; never writes binary assets or touches cloud DB.
  if (process.env.POKECA_TEST_REMOTE_SPRITES) {
    await page.route("**/__pokemon/catalog", (route) =>
      route.fulfill({
        json: [
          { id: 257, name: "バシャーモ" },
          { id: 477, name: "ヨノワール" },
          { id: 887, name: "ドラパルト" },
          { id: 1021, name: "タケルライコ" },
          { id: 10034, name: "メガリザードンX", english: "charizard-mega-x" },
          { id: 10035, name: "メガリザードンY", english: "charizard-mega-y" },
          { id: 10294, name: "メガゲッコウガ", english: "greninja-mega" },
        ],
      }),
    );
    await page.route("**/__pokemon/sprites/*.png", async (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-1);
      if (!/^[1-9][0-9]{0,4}\.png$/.test(id ?? "")) return route.abort();
      const response = await route.fetch({
        url: `https://raw.githubusercontent.com/PokeAPI/sprites/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites/pokemon/${id}`,
      });
      await route.fulfill({ response });
    });
  }
  await page.route("**/auth/v1/settings", (r) =>
    r.fulfill({ json: { external: { google: false } } }),
  );
});
import { readFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import type { Session } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
const status = JSON.parse(
  process.env.POKECA_LOCAL_STATUS_FILE
    ? readFileSync(process.env.POKECA_LOCAL_STATUS_FILE, "utf8")
    : execFileSync("npx", ["supabase", "status", "-o", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
);
if (new URL(status.API_URL).hostname !== "127.0.0.1") throw Error("local only");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
let server: ChildProcess, userId: string, session: Session;
let testEmail: string, testPassword: string;
test.beforeAll(async () => {
  const email = `browser-${randomUUID()}@example.invalid`,
    password = randomUUID() + "Aa1!";
  testEmail = email;
  testPassword = password;
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  userId = created.data.user.id;
  await admin.from("profiles").update({ status: "active" }).eq("id", userId);
  const client = createClient(status.API_URL, status.ANON_KEY, options);
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  session = login.data.session!;
  server = spawn(
    "node",
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "0.0.0.0",
      "--port",
      "5184",
      "--strictPort",
      "--bypass-lock",
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VITE_DATA_MODE: "supabase",
        VITE_SUPABASE_URL: status.API_URL,
        VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
      },
      stdio: "ignore",
    },
  );
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch("http://127.0.0.1:5184")).ok) return;
    } catch {
      /* wait for this local server only */
    }
    await setTimeout(100);
  }
  throw Error("local Vite startup failed");
});
// Every test gets a live session, including tests after explicit revocation scenarios.
test.beforeEach(async () => {
  const login = await createClient(
    status.API_URL,
    status.ANON_KEY,
    options,
  ).auth.signInWithPassword({ email: testEmail, password: testPassword });
  if (login.error) throw login.error;
  session = login.data.session!;
});
test.afterAll(async () => {
  server?.kill();
  const docs = await admin.from("documents").select("id").eq("owner", userId);
  for (const d of docs.data ?? []) {
    const images = await admin.storage.from("study-images").list(d.id);
    if (images.data?.length)
      await admin.storage
        .from("study-images")
        .remove(images.data.map((f) => `${d.id}/${f.name}`));
  }
  await admin.from("documents").delete().eq("owner", userId);
  await admin.from("decks").delete().eq("owner", userId);
  await admin.from("deck_types").delete().eq("owner", userId);
  await admin.from("practices").delete().eq("owner", userId);
  if (userId) await admin.auth.admin.deleteUser(userId);
});
test.use({
  viewport: { width: 375, height: 812 },
  isMobile: true,
  hasTouch: true,
});
test("real Supabase adapter saves, freezes construction, uploads, reviews and shares", async ({
  page,
}) => {
  await page.addInitScript(
    ({ session }) =>
      localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
    { session },
  );
  await page.goto("http://127.0.0.1:5184");
  await page.getByRole("button", { name: "プロフィールメニュー" }).click();
  await expect(page.getByText("一般ゲスト", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  await page
    .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
    .click();
  await page.getByLabel("デッキ系統", { exact: true }).fill("HTTPライコ");
  await page.getByLabel("型の名前（任意）").fill("HTTP型");
  await page.getByRole("button", { name: "アイコンラ", exact: true }).click();
  await page.getByRole("button", { name: "デッキ種類を保存" }).click();
  await expect(
    page.getByRole("heading", { name: "HTTP型", exact: true }),
  ).toBeVisible();
  const customType = page.locator("article").filter({
    has: page.getByRole("heading", { name: "HTTP型", exact: true }),
  });
  await customType.getByRole("button", { name: "この種類・型を編集" }).click();
  await page
    .getByRole("textbox", { name: "型の名前（任意）", exact: true })
    .fill("HTTP型改");
  await page.getByRole("button", { name: "デッキ種類を保存" }).click();
  await expect(
    page.getByRole("heading", { name: "HTTP型改", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "練習", exact: true }).click();
  await page.getByRole("button", { name: "＋ 練習会を登録" }).click();
  await page
    .getByLabel("テーマ", { exact: true })
    .fill("HTTP回\n非公開のテーマ詳細");
  await page.getByLabel("場所", { exact: true }).fill("会議室");
  await page.getByLabel("開始（端末の時間帯）").fill("2026-12-19T18:00");
  await page.getByLabel("終了（端末の時間帯）").fill("2026-12-19T20:00");
  await page.getByRole("button", { name: "練習回を作成" }).click();
  await expect(page.getByRole("button", { name: "ICSを保存" })).toBeVisible();
  expect(
    await page.locator(".practice-theme").evaluate((e) => e.textContent),
  ).toBe("HTTP回\n非公開のテーマ詳細");
  expect(
    decodeURIComponent(
      (await page
        .getByRole("link", { name: "Google予定へ追加" })
        .getAttribute("href")) ?? "",
    ),
  ).not.toContain("非公開");
  await page.getByText("この練習回を編集", { exact: true }).click();
  await page
    .getByRole("textbox", { name: "テーマ", exact: true })
    .fill("HTTP回\n非公開のテーマ詳細\n再編集");
  await page.getByRole("button", { name: "練習回の変更を保存" }).click();
  await expect(page.locator(".practice-theme")).toHaveText(
    "HTTP回\n非公開のテーマ詳細\n再編集",
  );
  expect(
    await page.locator(".practice-theme").evaluate((e) => e.textContent),
  ).toBe("HTTP回\n非公開のテーマ詳細\n再編集");
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("実接続の動画");
  await chooseSelect(
    page.getByRole("combobox", { name: "種類", exact: true }),
    "video",
  );
  await chooseSelect(
    page.getByRole("combobox", { name: "使用デッキ", exact: true }),
    { label: "ラ HTTP型改（HTTPライコ）" },
  );
  await chooseSelect(
    page.getByRole("combobox", { name: "相手デッキ", exact: true }),
    { label: "ド ボムドラパ（ドラパルト）" },
  );
  await expect(page.locator("form[data-study-form] textarea")).toHaveCount(0);
  await page.locator(".tiptap").fill(`ゲーム1・B視点・1ターン
準備する
実接続の本文`);
  await chooseSelect(page.getByLabel("共有する練習会", { exact: true }), {
    index: 1,
  });
  await page.getByRole("button", { name: "練習会に共有", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "練習会に共有", exact: true })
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
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await page
    .getByRole("button", { name: "コメントを開く", exact: true })
    .click();
  await revealControl(page.getByLabel("引用（任意・空欄なら対象全体）"));
  await page.getByLabel("引用（任意・空欄なら対象全体）").fill("準備");
  await page.getByLabel("コメント", { exact: true }).fill("実DBのレビュー");
  await page.getByRole("button", { name: "コメントを投稿" }).click();
  await expect(page.getByText("実DBのレビュー", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "本文へ戻る", exact: true }).click();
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
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page
    .getByRole("button", { name: "すべての座学を見る", exact: true })
    .click();
  await expect(page.locator(".document-grid article")).toHaveCount(1);
  await page
    .locator(".document-grid article")
    .filter({
      has: page.getByRole("heading", { name: "実接続の動画", exact: true }),
    })
    .getByRole("button", { name: "読む・コメント" })
    .click();
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await expect(
    page
      .getByRole("combobox", { name: "相手デッキ", exact: true })
      .locator("..")
      .locator("select"),
  ).toHaveValue("60000000-0000-0000-0000-000000000002");
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByText("詳細条件", { exact: true }).click();
  if (
    await page
      .getByRole("button", { name: "← 使用デッキの索引へ", exact: true })
      .isVisible()
  )
    await page
      .getByRole("button", { name: "← 使用デッキの索引へ", exact: true })
      .click();
  await page.getByRole("button", { name: /HTTPライコ.*件の座学/ }).click();
  await page.getByRole("button", { name: "HTTP型改", exact: true }).click();
  await chooseSelect(
    page.getByRole("combobox", { name: "相手系統で絞り込み", exact: true }),
    "ドラパルト",
  );
  await chooseSelect(
    page.getByRole("combobox", { name: "相手型で絞り込み", exact: true }),
    "ボムドラパ",
  );
  await expect(page.locator(".result-count")).toContainText("1件の座学");
  await page.screenshot({ path: "docs/mobile-supabase.png", fullPage: true });
});
test("real legacy conversion keeps images, old snapshot and review identity", async ({
  page,
}) => {
  const env = "00000000-0000-0000-0000-000000000001";
  const oldDeck = await admin
    .from("decks")
    .insert({
      owner: userId,
      family: "旧ドラパルト",
      variant: "旧型",
      name: "過去の構築版",
      mascot: "ド",
      code: "OLD-PRIVATE-CODE",
      environment_id: env,
    })
    .select()
    .single();
  if (oldDeck.error) throw oldDeck.error;
  const metadata = {
    deck: oldDeck.data.id,
    deckSnapshot: {
      family: "旧ドラパルト",
      variant: "旧型",
      mascot: "ド",
      code: "OLD-PRIVATE-CODE",
    },
    summary: "旧独立サマリー",
    scenes: [
      {
        id: "legacy-scene",
        game: "1",
        player: "A",
        turn: "2",
        action: "旧実行動",
      },
    ],
  };
  const created = await admin
    .from("documents")
    .insert({
      publication_state: "published",
      owner: userId,
      title: "旧実資料",
      kind: "video",
      scope: "private",
      environment_id: env,
      body: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "旧実本文" }] },
        ],
      },
      plain: "旧実本文",
      metadata,
    })
    .select()
    .single();
  if (created.error) throw created.error;
  let original = created.data;
  const path = `${original.id}/legacy.png`;
  const upload = await admin.storage
    .from("study-images")
    .upload(
      path,
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
        "base64",
      ),
      { contentType: "image/png" },
    );
  if (upload.error) throw upload.error;
  const updated = await admin
    .from("documents")
    .update({
      body: {
        type: "doc",
        content: [
          ...original.body.content,
          { type: "image", attrs: { src: path } },
        ],
      },
    })
    .eq("id", original.id)
    .select()
    .single();
  if (updated.error) throw updated.error;
  original = updated.data;
  const thread = await admin
    .from("threads")
    .insert({
      document_id: original.id,
      author: userId,
      scene_id: "legacy-scene",
      scene_context: { game: "1", player: "A", turn: "2" },
      anchor: {
        documentId: original.id,
        revision: original.revision,
        from: 0,
        to: 4,
        quote: "旧実行動",
        text: "旧実行動\n\n\n",
      },
    })
    .select()
    .single();
  if (thread.error) throw thread.error;
  await admin.from("comments").insert({
    thread_id: thread.data.id,
    author: userId,
    body: "旧実レビュー",
  });
  const practice = await admin
    .from("practices")
    .insert({
      owner: userId,
      title: "旧資料検証回",
      location: "会議室",
      starts: "2026-12-19T10:00:00Z",
      ends: "2026-12-19T12:00:00Z",
      environment_id: env,
    })
    .select()
    .single();
  if (practice.error) throw practice.error;
  await admin
    .from("participants")
    .insert({ practice_id: practice.data.id, user_id: userId });
  const frozen = await admin
    .from("documents")
    .insert({
      publication_state: "published",
      owner: userId,
      title: "旧固定版",
      kind: "video",
      scope: "practice",
      practice_id: practice.data.id,
      snapshot: true,
      environment_id: env,
      body: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "旧実本文" }] },
        ],
      },
      plain: "旧実本文",
      metadata,
    })
    .select()
    .single();
  if (frozen.error) throw frozen.error;
  await page.addInitScript(
    ({ session }) =>
      localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
    { session },
  );
  await page.goto("http://127.0.0.1:5184");
  await page.getByLabel("キーワード・タグ").fill("旧実資料");
  await page.getByRole("button", { name: "読む・コメント" }).click();
  await expect(page.locator(".tiptap")).toContainText("旧独立サマリー");
  await expect(page.locator(".tiptap img")).toBeVisible();
  await page
    .getByRole("button", { name: "コメントを開く", exact: true })
    .click();
  await expect(page.getByText("旧実レビュー", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "本文へ戻る", exact: true }).click();
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await expect(page.locator("form[data-study-form] textarea")).toHaveCount(0);
  await expect(page.getByText("旧実レビュー", { exact: true })).toHaveCount(0);
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await page
    .getByRole("button", { name: "コメントを開く", exact: true })
    .click();
  await expect(page.getByText("旧実レビュー", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "本文へ戻る", exact: true }).click();
  const saved = await admin
    .from("documents")
    .select("*")
    .eq("id", original.id)
    .single();
  expect(saved.data.metadata.unifiedBodyVersion).toBe(1);
  expect(saved.data.metadata.used_type.name).toBe("旧型");
  expect(saved.data.metadata.deckSnapshot).toBeUndefined();
  const oldLink = await admin
    .from("legacy_deck_links")
    .select("*")
    .eq("document_id", original.id)
    .single();
  expect(oldLink.data.metadata.deck).toBe(oldDeck.data.id);
  expect(saved.data.metadata.scenes).toBeUndefined();
  const archive = await admin
    .from("legacy_archives")
    .select("*")
    .eq("document_id", original.id)
    .single();
  expect(archive.data.metadata.scenes).toEqual(metadata.scenes);
  expect(saved.data.plain).toContain("旧独立サマリー");
  expect(
    saved.data.body.content.some(
      (n: { type: string; attrs?: { src: string } }) =>
        n.type === "image" && n.attrs?.src === path,
    ),
  ).toBe(true);
  const retained = await admin
    .from("threads")
    .select("*")
    .eq("id", thread.data.id)
    .single();
  expect(retained.data.anchor.revision).toBe(original.revision);
  expect(retained.data.scene_id).toBe("legacy-scene");
  const unchanged = await admin
    .from("documents")
    .select("*")
    .eq("id", frozen.data.id)
    .single();
  expect(unchanged.data).toEqual(frozen.data);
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
  const references = await admin
    .from("practice_studies")
    .select("*")
    .eq("document_id", original.id);
  expect(references.data).toHaveLength(1);
  const shared = await admin
    .from("documents")
    .select("*")
    .eq("id", original.id)
    .single();
  expect(shared.data.metadata.scenes).toBeUndefined();
  expect(shared.data.metadata.summary).toBeUndefined();
  expect(shared.data.metadata.used_type.name).toBe("旧型");
  expect(JSON.stringify(shared.data.metadata)).not.toContain(
    "OLD-PRIVATE-CODE",
  );
  expect(shared.data.plain).toContain("旧独立サマリー");
  expect(
    shared.data.body.content.find((n: { type: string }) => n.type === "image")
      .attrs.src,
  ).toBe(path);
  const preserved = await admin
    .from("documents")
    .select("*")
    .eq("id", frozen.data.id)
    .single();
  expect(preserved.data).toEqual(frozen.data);
});
test("desktop real DB type edit and both-side dictionary search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(
    ({ session }) =>
      localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
    { session },
  );
  await page.goto("http://127.0.0.1:5184");
  await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
  await page
    .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
    .click();
  await page.getByLabel("デッキ系統", { exact: true }).fill("PC研究系統");
  await page.getByLabel("型の名前（任意）").fill("PC研究型");
  await page.getByRole("button", { name: "アイコン超", exact: true }).click();
  await page.getByRole("button", { name: "デッキ種類を保存" }).click();
  const row = page.locator("article").filter({
    has: page.getByRole("heading", { name: "PC研究型", exact: true }),
  });
  await row.getByRole("button", { name: "この種類・型を編集" }).click();
  await page
    .getByRole("textbox", { name: "型の名前（任意）", exact: true })
    .fill("PC研究型改");
  await page.getByRole("button", { name: "デッキ種類を保存" }).click();
  await expect(
    page.getByRole("heading", { name: "PC研究型改", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  await page.getByLabel("タイトル", { exact: true }).fill("PC実DB対面");
  await chooseSelect(
    page.getByRole("combobox", { name: "使用デッキ", exact: true }),
    { label: "超 PC研究型改（PC研究系統）" },
  );
  await chooseSelect(
    page.getByRole("combobox", { name: "相手デッキ", exact: true }),
    { label: "ラ タケルライコ" },
  );
  await page.locator(".tiptap").fill("PCで残す本文");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByLabel("キーワード・タグ").fill("PC実DB対面");
  await page.getByRole("button", { name: "読む・コメント" }).click();
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await expect(
    page
      .getByRole("combobox", { name: "相手デッキ", exact: true })
      .locator("..")
      .locator("select"),
  ).toHaveValue("60000000-0000-0000-0000-000000000005");
  await page
    .getByRole("button", { name: "座学ライブラリ", exact: true })
    .click();
  await page.getByText("詳細条件", { exact: true }).click();
  if (
    await page
      .getByRole("button", { name: "← 使用デッキの索引へ", exact: true })
      .isVisible()
  )
    await page
      .getByRole("button", { name: "← 使用デッキの索引へ", exact: true })
      .click();
  await page.getByRole("button", { name: /PC研究系統.*件の座学/ }).click();
  await page.getByRole("button", { name: "PC研究型改", exact: true }).click();
  await chooseSelect(
    page.getByRole("combobox", { name: "相手系統で絞り込み", exact: true }),
    "タケルライコ",
  );
  await expect(page.locator(".result-count")).toContainText("1件の座学");
  await page.screenshot({
    path: "docs/desktop-supabase-types.png",
    fullPage: true,
  });
});
for (const width of [1440, 375])
  test(`real DB ordered Pokemon pair persists and loads at ${width}px`, async ({
    page,
  }) => {
    test.skip(
      !process.env.POKECA_TEST_ASSETS,
      "Optional images must be prepared independently",
    );
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(
      ({ session }) =>
        localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
      { session },
    );
    await page.goto("http://127.0.0.1:5184");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    const family = `画像実${width}`,
      variant = `2匹型${width}`;
    await page
      .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
      .click();
    await page.getByLabel("デッキ系統", { exact: true }).fill(family);
    await page.getByLabel("型の名前（任意）").fill(variant);
    await choosePokemon(page, "ヨノワール", "ヨノワール");
    await choosePokemon(page, "ドラパルト", "ドラパルト");
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    const getType = async () => {
      const result = await admin
        .from("deck_types")
        .select("*")
        .eq("owner", userId)
        .eq("family", family)
        .single();
      if (result.error) throw result.error;
      return result.data;
    };
    expect(
      (await getType()).representative_pokemon.map((p: { id: number }) => p.id),
    ).toEqual([477, 887]);
    const row = page.locator(".type-grid article").filter({
      has: page.getByRole("heading", { name: variant, exact: true }),
    });
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["ヨノワール", "ドラパルト"]);
    await page
      .getByRole("button", { name: "メインを変更", exact: true })
      .click();
    await choosePokemon(page, "バシャーモ", "バシャーモ");
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect
      .poll(async () =>
        (await getType()).representative_pokemon
          .map((p: { id: number }) => p.id)
          .join(","),
      )
      .toBe("257,887");
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await page
      .getByRole("button", { name: "メインを変更", exact: true })
      .click();
    await choosePokemon(page, "ヨノワール", "ヨノワール");
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect
      .poll(async () =>
        (await getType()).representative_pokemon
          .map((p: { id: number }) => p.id)
          .join(","),
      )
      .toBe("477,887");
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await page.getByRole("button", { name: "ドラパルトを解除" }).click();
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect
      .poll(async () => (await getType()).representative_pokemon.length)
      .toBe(1);
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await choosePokemon(page, "ドラパルト", "ドラパルト");
    await page
      .getByRole("button", { name: "メインとサブを入れ替える" })
      .click();
    await page.getByRole("button", { name: "デッキ種類を保存" }).click();
    await expect
      .poll(async () =>
        (await getType()).representative_pokemon
          .map((p: { id: number }) => p.id)
          .join(","),
      )
      .toBe("887,477");
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByRole("button", { name: "＋ 座学を書く" }).click();
    const title = `実画像動画${width}`;
    await page.getByLabel("タイトル", { exact: true }).fill(title);
    await chooseSelect(
      page.getByRole("combobox", { name: "種類", exact: true }),
      "video",
    );
    await chooseSelect(
      page.getByRole("combobox", { name: "使用デッキ", exact: true }),
      { label: `◈ ${variant}（${family}）` },
    );
    await chooseSelect(
      page.getByRole("combobox", { name: "相手デッキ", exact: true }),
      { label: "ド ボムドラパ（ドラパルト）" },
    );
    await page.locator(".tiptap").fill("2匹を使う動画研究");
    await page
      .getByRole("button", {
        name: /^(?:下書きとして保存|変更を保存)$/,
        exact: true,
      })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    const stored = await admin
      .from("documents")
      .select("*")
      .eq("owner", userId)
      .eq("title", title)
      .single();
    expect(
      stored.data.metadata.used_type.representative_pokemon.map(
        (p: { id: number }) => p.id,
      ),
    ).toEqual([887, 477]);
    expect(
      stored.data.metadata.opponent_type.representative_pokemon.map(
        (p: { id: number }) => p.id,
      ),
    ).toEqual([887, 477]);
    await page
      .getByRole("button", { name: "座学ライブラリ", exact: true })
      .click();
    await page.getByLabel("キーワード・タグ").fill(title);
    const article = page.locator(".document-grid article");
    await expect(article).toHaveCount(1);
    const images = article.locator("img");
    await expect(images).toHaveCount(4);
    for (const image of await images.all()) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((e) => (e as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    }
    expect(
      await images.evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute("alt")),
      ),
    ).toEqual(["ドラパルト", "ヨノワール", "ドラパルト", "ヨノワール"]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const box = await article.boundingBox();
    for (const image of await images.all()) {
      const rect = await image.boundingBox();
      expect(rect!.x).toBeGreaterThanOrEqual(box!.x);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(box!.x + box!.width);
    }
    const groups = article.locator(".dictionary-types .pokemon-icon");
    for (const group of await groups.all()) {
      const pair = await group.locator("img").all();
      const first = await pair[0].boundingBox(),
        second = await pair[1].boundingBox();
      expect(first!.x + first!.width).toBeLessThanOrEqual(second!.x);
    }
    await page.screenshot({
      path: `docs/real-pokemon-pair-${width}.png`,
      fullPage: true,
    });
  });
for (const width of [375, 1440])
  test(`real DB mega variety IDs survive editing ${width}`, async ({
    page,
  }) => {
    test.skip(
      !process.env.POKECA_TEST_REMOTE_SPRITES,
      "Explicit public test sprites required",
    );
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(
      ({ session }) =>
        localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
      { session },
    );
    await page.goto("http://127.0.0.1:5184");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await page
      .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
      .click();
    const family = `メガ実DB${width}`;
    await page.getByLabel("デッキ系統", { exact: true }).fill(family);
    await choosePokemon(page, "メガリザードンX", "メガリザードンX");
    await choosePokemon(page, "メガリザードンY", "メガリザードンY");
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    await expect(page.getByRole("status")).toHaveText("保存しました");
    const read = async () => {
      const result = await admin
        .from("deck_types")
        .select("representative_pokemon")
        .eq("owner", userId)
        .eq("family", family)
        .single();
      if (result.error) throw result.error;
      return result.data.representative_pokemon;
    };
    expect(await read()).toEqual([
      { id: 10034, name: "メガリザードンX" },
      { id: 10035, name: "メガリザードンY" },
    ]);
    const row = page.locator(".type-grid article").filter({
      has: page.getByRole("heading", { name: family, exact: true }),
    });
    await row.getByRole("button", { name: "この種類・型を編集" }).click();
    await expect(
      page.locator(
        ".pokemon-selected-list .pokemon-unit small:not(.pokemon-slot)",
      ),
    ).toHaveText(["メガリザードンX", "メガリザードンY"]);
    await page
      .getByRole("button", { name: "メインを変更", exact: true })
      .click();
    await choosePokemon(page, "メガゲッコウガ", "メガゲッコウガ");
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    await expect.poll(read).toEqual([
      { id: 10294, name: "メガゲッコウガ" },
      { id: 10035, name: "メガリザードンY" },
    ]);
  });
for (const width of [1440, 375])
  test(`real member approval and session gates ${width}`, async ({ page }) => {
    await admin.from("profiles").update({ role: "admin" }).eq("id", userId);
    const renewed = await createClient(
      status.API_URL,
      status.ANON_KEY,
      options,
    ).auth.signInWithPassword({ email: testEmail, password: testPassword });
    if (renewed.error) throw renewed.error;
    session = renewed.data.session!;
    const created = await admin.auth.admin.createUser({
      email: `pending-${randomUUID()}@example.invalid`,
      password: randomUUID() + "Aa1!",
      email_confirm: true,
    });
    if (created.error) throw created.error;
    const target = created.data.user.id;
    try {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(
        ({ session }) =>
          localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
        { session },
      );
      await page.goto("http://127.0.0.1:5184");
      await page.getByRole("button", { name: "メンバー", exact: true }).click();
      await page.getByLabel("メンバーを検索").fill(target);
      const card = page.locator(".member-grid article");
      await expect(card).toHaveCount(1);
      await card.getByRole("checkbox").check();
      await card
        .getByRole("button", { name: "承認してメンバーへ追加" })
        .click();
      await expect(card).toContainText("利用中");
      await chooseSelect(card.getByRole("combobox"), "core");
      await card.getByRole("button", { name: "役割を保存" }).click();
      await expect
        .poll(
          async () =>
            (
              await admin
                .from("profiles")
                .select("role")
                .eq("id", target)
                .single()
            ).data?.role,
        )
        .toBe("core");
      await card.getByRole("button", { name: "利用を停止" }).click();
      await expect(card).toContainText("利用停止");
      await card.getByRole("button", { name: "利用を再開" }).click();
      await expect(card).toContainText("利用中");
      await page
        .getByRole("button", { name: "失効可能な招待リンクを作成" })
        .click();
      await expect(page.getByLabel("作成した招待リンク")).toHaveValue(
        /invite=[a-f0-9]{64}/,
      );
      await page.screenshot({
        path: `docs/real-members-${width}.png`,
        fullPage: true,
      });
      await page.reload();
      // The restored members route starts its own directory action; wait before testing account operations.
      await expect(page.getByRole("status")).toHaveText("完了しました");
      await page.getByRole("button", { name: "プロフィールメニュー" }).click();
      await expect(
        page
          .getByRole("region", { name: "アカウント操作" })
          .getByText("管理者", { exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "ログアウト", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Googleでログイン" }),
      ).toBeVisible();
    } finally {
      await admin.from("member_invites").delete().eq("created_by", userId);
      await admin.auth.admin.deleteUser(target);
      await admin.from("profiles").update({ role: "guest" }).eq("id", userId);
    }
  });
test("pending account sees only its gate and can restore/logout", async ({
  page,
}) => {
  const email = `gate-${randomUUID()}@example.invalid`,
    password = randomUUID() + "Aa1!";
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  const c = createClient(status.API_URL, status.ANON_KEY, options);
  const login = await c.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)),
      login.data.session,
    );
    for (const width of [320, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto("http://127.0.0.1:5184");
      await expect(
        page.getByRole("heading", { name: "管理者の承認をお待ちください" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "＋ 座学を書く" }),
      ).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `docs/pending-${width}.png`,
        fullPage: true,
      });
    }
    await page
      .getByRole("button", { name: "別のアカウントでログインする" })
      .click();
    await expect(
      page.getByRole("button", { name: "Googleでログイン" }),
    ).toBeVisible();
  } finally {
    await admin.auth.admin.deleteUser(created.data.user.id);
  }
});
test("auth entry distinguishes demo, disabled Google and callback errors without echoing secrets", async ({
  page,
}) => {
  await page.goto(process.env.POKECA_DEMO_URL || "http://127.0.0.1:5173");
  await expect(page.locator(".demo-notice")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Googleでログイン", exact: true }),
  ).toHaveCount(0);
  await page.goto("http://127.0.0.1:5184");
  await expect(
    page.getByRole("button", { name: "Googleでログイン", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("Googleログインを準備中です。", { exact: false }),
  ).toBeVisible();
  await page.goto(
    "http://127.0.0.1:5184/auth/callback?error=access_denied&error_description=DO-NOT-ECHO",
  );
  await expect(page.getByRole("status")).toContainText("キャンセル");
  await expect(page.locator("body")).not.toContainText("DO-NOT-ECHO");
  await expect(page).toHaveURL("http://127.0.0.1:5184/#/studies");
  await page.goto("http://127.0.0.1:5184/auth/callback");
  await expect(page.getByRole("status")).toContainText(
    "認証コードがありません",
  );
  await page.goto(
    "http://127.0.0.1:5184/auth/callback?code=invalid-local-test",
  );
  await expect(page.getByRole("status")).toContainText("同じブラウザ");
  await expect(page.getByRole("button", { name: "＋ 座学を書く" })).toHaveCount(
    0,
  );
  await page.screenshot({ path: "docs/auth-callback-error-375.png" });
});
test("Google initiation uses S256 and the exact application callback", async ({
  page,
}) => {
  await page.route("**/auth/v1/settings", (r) =>
    r.fulfill({ json: { external: { google: true } } }),
  );
  let authorize: URL | undefined;
  await page.route("**/auth/v1/authorize?**", (r) => {
    authorize = new URL(r.request().url());
    return r.fulfill({
      contentType: "text/html",
      body: "Local test: provider redirect intercepted",
    });
  });
  await page.goto("http://127.0.0.1:5184");
  await page
    .getByRole("button", { name: "Googleでログイン", exact: true })
    .click();
  await expect(
    page.getByText("Local test: provider redirect intercepted"),
  ).toBeVisible();
  expect(authorize!.searchParams.get("provider")).toBe("google");
  expect(authorize!.searchParams.get("redirect_to")).toBe(
    "http://127.0.0.1:5184/auth/callback",
  );
  expect(authorize!.searchParams.get("code_challenge_method")).toBe("s256");
  expect(authorize!.searchParams.get("code_challenge")).toMatch(
    /^[A-Za-z0-9_-]{43}$/,
  );
});
test("actual LAN HTTP blocks PKCE before authorization and preserves demo usability", async ({
  page,
}) => {
  let authorizeCalls = 0;
  await page.route("**/auth/v1/authorize?**", (r) => {
    authorizeCalls++;
    return r.abort();
  });
  test.skip(
    !process.env.POKECA_LAN_ORIGIN,
    "Set POKECA_LAN_ORIGIN for optional real LAN tests",
  );
  const lan = new URL(process.env.POKECA_LAN_ORIGIN!);
  lan.port = "5184";
  await page.goto(lan.href);
  expect(await page.evaluate(() => isSecureContext)).toBe(false);
  expect(await page.evaluate(() => Boolean(crypto.subtle))).toBe(false);
  await expect(
    page.getByText(
      "このHTTP/LANページでは安全なGoogleログインを開始できません。",
      { exact: false },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Googleでログイン", exact: true }),
  ).toBeDisabled();
  expect(authorizeCalls).toBe(0);
  await page.screenshot({ path: "docs/auth-lan-block-375.png" });
});
test("expired session with revoked refresh token returns to login without cached private content", async ({
  page,
}) => {
  const stale = {
    ...session,
    expires_at: 1,
    expires_in: 0,
    refresh_token: "revoked-local-fixture",
  };
  await page.addInitScript(
    (s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)),
    stale,
  );
  await page.goto("http://127.0.0.1:5184");
  // Login is also the initial render while asynchronous SDK recovery is pending.
  // Require completed removal, then verify the final unauthenticated screen.
  await expect
    .poll(
      () => page.evaluate(() => localStorage.getItem("sb-127-auth-token")),
      {
        timeout: 10000,
        message: "revoked session must be removed after asynchronous recovery",
      },
    )
    .toBeNull();
  await expect(
    page.getByRole("button", { name: "Googleでログイン", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "＋ 座学を書く" })).toHaveCount(
    0,
  );
});
test("malformed invitation removes old pending token and sanitizes address", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("pokeca-pending-invite", "a".repeat(64)),
  );
  await page.goto("http://127.0.0.1:5184/?invite=invalid-test");
  await expect(page.getByRole("status")).toContainText("招待リンクが無効");
  expect(
    await page.evaluate(() => sessionStorage.getItem("pokeca-pending-invite")),
  ).toBeNull();
  expect(new URL(page.url()).searchParams.has("invite")).toBe(false);
});
test("real local PKCE code exchange restores a session using the local email sink, not Google", async ({
  page,
}) => {
  const email = `pkce-invite-${randomUUID()}@example.invalid`;
  const created = await admin.auth.admin.createUser({
    email,
    password: randomUUID() + "Aa1!",
    email_confirm: true,
  });
  if (created.error) throw created.error;
  const target = created.data.user.id;
  let inviteId = "";
  let mailId = "";
  try {
    await admin.from("profiles").update({ role: "admin" }).eq("id", userId);
    const issuer = createClient(status.API_URL, status.ANON_KEY, options);
    const signed = await issuer.auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });
    if (signed.error) throw signed.error;
    const invitation = await issuer.rpc("create_member_invite", {
      invite_role: "guest",
      hours: 1,
      target,
    });
    if (invitation.error) throw invitation.error;
    inviteId = invitation.data.id;
    await admin.from("profiles").update({ role: "guest" }).eq("id", userId);
    await page.goto(`http://127.0.0.1:5184/?invite=${invitation.data.token}`);
    await page.evaluate(async (email) => {
      const { db } = await import("/src/app/runtime.ts");
      const { error } = await db.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: "http://127.0.0.1:5184/auth/callback",
        },
      });
      if (error) throw Error("Local PKCE email request failed");
    }, email);

    for (let i = 0; i < 40; i++) {
      const box = await (
        await fetch("http://127.0.0.1:54324/api/v1/messages")
      ).json();
      const mail = box.messages.find((m: { To: { Address: string }[] }) =>
        m.To.some((t) => t.Address === email),
      );
      if (mail) {
        mailId = mail.ID;
        break;
      }
      await setTimeout(100);
    }
    expect(Boolean(mailId)).toBe(true);
    const mail = await (
      await fetch(`http://127.0.0.1:54324/api/v1/message/${mailId}`)
    ).json();
    const match = String(mail.HTML).match(
      /href="([^"]*\/auth\/v1\/verify[^"]*)"/,
    );
    expect(Boolean(match)).toBe(true);
    const url = new URL(match![1].replaceAll("&amp;", "&"));
    expect(url.origin).toBe(status.API_URL);
    const verified = await fetch(url, { redirect: "manual" });
    expect(verified.status).toBe(303);
    const redirect = new URL(verified.headers.get("location")!);
    const code = redirect.searchParams.get("code");
    expect(Boolean(code)).toBe(true);
    await page.goto(
      `http://127.0.0.1:5184/auth/callback?code=${encodeURIComponent(code!)}`,
    );
    await expect(
      page.getByRole("heading", { name: "管理者の承認をお待ちください" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toHaveCount(0);
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "このアカウントで招待を受諾" })
      .click();
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toBeVisible();
    expect(new URL(page.url()).searchParams.has("code")).toBe(false);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "プロフィールメニュー" }).click();
    await page.getByRole("button", { name: "ログアウト", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Googleでログイン", exact: true }),
    ).toBeVisible();
    await fetch("http://127.0.0.1:54324/api/v1/messages", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ IDs: [mailId] }),
    });
  } finally {
    await admin.from("profiles").update({ role: "guest" }).eq("id", userId);
    if (inviteId)
      await admin.from("member_invites").delete().eq("id", inviteId);
    await admin.auth.admin.deleteUser(target);
  }
});
test("server session revocation clears the current UI and returns to login", async ({
  page,
}) => {
  const email = `revocation-${randomUUID()}@example.invalid`,
    password = randomUUID() + "Aa1!";
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  const id = created.data.user.id;
  await admin.from("profiles").update({ status: "active" }).eq("id", id);
  const c = createClient(status.API_URL, status.ANON_KEY, options);
  const login = await c.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)),
      login.data.session,
    );
    await page.goto("http://127.0.0.1:5184");
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toBeVisible();
    await admin.auth.admin.signOut(login.data.session!.access_token, "local");
    await page.getByRole("button", { name: "プロフィールメニュー" }).click();
    await page
      .getByRole("button", { name: "最新情報を取得", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Googleでログイン", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "＋ 座学を書く" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => localStorage.getItem("sb-127-auth-token")),
    ).toBeNull();
  } finally {
    await admin.auth.admin.deleteUser(id);
  }
});
for (const width of [375, 1440])
  test(`deck regulation persists with real local DB at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(
      ({ session }) =>
        localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
      { session },
    );
    await page.goto("http://127.0.0.1:5184");
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await page
      .getByRole("button", { name: "＋ デッキ種類を登録", exact: true })
      .click();
    const select = page.getByRole("combobox", {
      name: "レギュレーション",
      exact: true,
    });
    await expect(select).toContainText("Hレギュ");
    await page
      .getByLabel("デッキ系統", { exact: true })
      .fill(`環境試験${width}`);
    await chooseSelect(select, { label: "エクストラ" });
    await expect(page.locator(".environment-summary")).toContainText(
      "標準マーク制限なし",
    );
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    const row = page.locator("article").filter({
      has: page.getByRole("heading", {
        name: `環境試験${width}`,
        exact: true,
      }),
    });
    await expect(row.locator(".environment-summary")).toContainText(
      "エクストラ",
    );
    const saved = await admin
      .from("deck_types")
      .select("environment_id")
      .eq("owner", userId)
      .eq("name", `環境試験${width}`)
      .single();
    expect(saved.error).toBeNull();
    expect(saved.data?.environment_id).toBe(
      "00000000-0000-0000-0000-000000000002",
    );
    await page.reload();
    await page.getByRole("button", { name: "デッキ種類", exact: true }).click();
    await row
      .getByRole("button", { name: "この種類・型を編集", exact: true })
      .click();
    await expect(select).toContainText("エクストラ");
    await chooseSelect(select, { label: "Hレギュ（本人指定） · 現行" });
    await page
      .getByRole("button", { name: "デッキ種類を保存", exact: true })
      .click();
    await expect(row.locator(".environment-summary")).toContainText("H・I・J");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

test("first-save image failure, slow retry, duplicate activation and lost responses stay one operation", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.addInitScript(
    ({ session }) =>
      localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
    { session },
  );
  await page.goto("http://127.0.0.1:5184");
  await page.getByRole("button", { name: "＋ 座学を書く" }).click();
  const title = `retry-fixture-${randomUUID()}`;
  await page.getByLabel("タイトル", { exact: true }).fill(title);
  await page.locator(".tiptap").fill("通信エラーでも入力を保持");
  await page.getByLabel("本文画像（保存前に選択できます）").setInputFiles({
    name: "fixture.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.locator(".tiptap img")).toBeVisible();
  let createRequests = 0,
    failCreate = true;
  await page.route("**/rest/v1/rpc/create_document_once", async (route) => {
    createRequests++;
    const response = await route.fetch();
    if (failCreate) {
      failCreate = false;
      return route.abort("failed");
    }
    await route.fulfill({ response });
  });
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).not.toHaveText("処理中です…");
  await expect(page.locator("[data-study-form]")).toBeVisible();
  const initial = await admin
    .from("documents")
    .select("id,revision,scope")
    .eq("owner", userId)
    .eq("title", title);
  expect(initial.data).toHaveLength(1);
  expect(initial.data![0].scope).toBe("private");
  let failUpload = true;
  await page.route("**/storage/v1/object/study-images/**", async (route) => {
    if (route.request().method() === "POST" && failUpload) {
      failUpload = false;
      return route.abort("failed");
    }
    await route.continue();
  });
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).not.toHaveText("処理中です…");
  await expect(page.locator(".tiptap img")).toBeVisible();
  expect(
    (
      await admin
        .from("study_pending_uploads")
        .select("path")
        .eq("document_id", initial.data![0].id)
    ).data,
  ).toHaveLength(1);
  let editRequests = 0,
    loseEditResponse = true;
  await page.route("**/rest/v1/rpc/edit_document", async (route) => {
    editRequests++;
    await setTimeout(700);
    const response = await route.fetch();
    if (loseEditResponse) {
      loseEditResponse = false;
      return route.abort("failed");
    }
    await route.fulfill({ response });
  });
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
  await expect(
    page.getByRole("button", {
      name: "保存中…（画像もアップロードしています）",
    }),
  ).toBeDisabled();
  await expect(page.locator(".tiptap")).toHaveAttribute(
    "contenteditable",
    "false",
  );
  await expect(page.getByRole("status")).not.toHaveText("処理中です…");
  await expect(page.locator("[data-study-form]")).toBeVisible();
  const committed = await admin
    .from("documents")
    .select("id,revision")
    .eq("owner", userId)
    .eq("title", title);
  expect(committed.data).toHaveLength(1);
  expect(editRequests).toBe(1);
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText("保存しました");
  await expect(page.locator(".tiptap img")).toBeVisible();
  const retried = await admin
    .from("documents")
    .select("id,revision")
    .eq("owner", userId)
    .eq("title", title);
  expect(retried.data).toEqual(committed.data);
  expect(createRequests).toBe(4);
  expect(
    (
      await admin
        .from("study_pending_uploads")
        .select("path")
        .eq("document_id", initial.data![0].id)
    ).data,
  ).toHaveLength(0);
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await page.getByLabel("タイトル", { exact: true }).fill(title + "-edited");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: title + "-edited", exact: true }),
  ).toBeVisible();
  expect(
    (await admin.from("documents").select("id").eq("id", initial.data![0].id))
      .data,
  ).toHaveLength(1);
  // Browser navigation during a delayed response must not be undone by stale completion.
  await revealControl(
    page.getByRole("button", { includeHidden: true, name: "この座学を編集" }),
  );
  await page
    .getByRole("button", { includeHidden: true, name: "この座学を編集" })
    .click();
  await page
    .getByLabel("タイトル", { exact: true })
    .fill(title + "-left-editor");
  await page
    .getByRole("button", {
      name: /^(?:下書きとして保存|変更を保存)$/,
      exact: true,
    })
    .click();
  await expect(page.locator(".tiptap")).toHaveAttribute(
    "contenteditable",
    "false",
  );
  await page.evaluate(() => history.go(-3));
  await expect(page).toHaveURL(/#\/studies$/);
  await expect
    .poll(
      async () =>
        (
          await admin
            .from("documents")
            .select("title")
            .eq("id", initial.data![0].id)
            .single()
        ).data?.title,
    )
    .toBe(title + "-left-editor");
  await setTimeout(1000);
  await expect(page).toHaveURL(/#\/studies$/);
});

test("explicit publication keeps real draft images private and retries failed upload before publishing", async ({
  page,
}) => {
  test.setTimeout(120000);
  const email = `publication-viewer-${randomUUID()}@example.invalid`,
    password = randomUUID() + "Aa1!";
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  const viewerId = created.data.user.id;
  const viewer = createClient(status.API_URL, status.ANON_KEY, options);
  try {
    const profiles = await admin
      .from("profiles")
      .update({ status: "active", role: "core" })
      .in("id", [userId, viewerId]);
    if (profiles.error) throw profiles.error;
    const login = await viewer.auth.signInWithPassword({ email, password });
    if (login.error) throw login.error;
    await page.addInitScript(
      ({ session }) =>
        localStorage.setItem("sb-127-auth-token", JSON.stringify(session)),
      { session },
    );
    await page.goto("http://127.0.0.1:5184");
    await page
      .getByRole("button", { name: "＋ 座学を書く", exact: true })
      .click();
    const title = `explicit-publication-${randomUUID()}`;
    await page.getByLabel("タイトル", { exact: true }).fill(title);
    await page.locator(".tiptap").fill("公開前に守る本文と画像");
    const pixel = {
      name: "publication.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKh8AAAAASUVORK5CYII=",
        "base64",
      ),
    };
    await page
      .getByLabel("本文画像（保存前に選択できます）")
      .setInputFiles(pixel);
    await expect(page.locator(".tiptap img")).toHaveCount(1);
    await page
      .getByRole("button", { name: "下書きとして保存", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    const draftResult = await admin
      .from("documents")
      .select("*")
      .eq("owner", userId)
      .eq("title", title)
      .single();
    if (draftResult.error) throw draftResult.error;
    const draft = draftResult.data;
    expect(draft).toMatchObject({
      publication_state: "draft",
      scope: "private",
    });
    const image = draft.body.content.find(
      (n: { type: string }) => n.type === "image",
    ).attrs.src;
    const hidden = await viewer
      .from("documents")
      .select("id")
      .eq("id", draft.id);
    expect(hidden.error).toBeNull();
    expect(hidden.data).toEqual([]);
    expect(
      (await viewer.storage.from("study-images").download(image)).error,
    ).toBeTruthy();
    const edit = page.getByRole("button", {
      name: "この座学を編集",
      includeHidden: true,
    });
    await revealControl(edit);
    await edit.click();
    await page
      .getByLabel("本文画像（保存前に選択できます）")
      .setInputFiles({ ...pixel, name: "publication-second.png" });
    await expect(page.locator(".tiptap img")).toHaveCount(2);
    const uploadPattern = `${status.API_URL}/storage/v1/object/study-images/**`;
    await page.route(uploadPattern, (route) =>
      ["POST", "PUT"].includes(route.request().method())
        ? route.fulfill({
            status: 500,
            json: {
              message: "fixture upload failure",
              error: "fixture",
              statusCode: "500",
            },
          })
        : route.continue(),
    );
    await page.getByRole("button", { name: "公開する", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "公開する", exact: true })
      .click();
    await expect(page.locator("[data-study-form]")).toBeVisible();
    await expect(page.getByRole("status")).toHaveAttribute(
      "data-tone",
      "error",
    );
    const failed = await admin
      .from("documents")
      .select("publication_state,scope,body")
      .eq("id", draft.id)
      .single();
    expect(failed.data).toEqual({
      publication_state: "draft",
      scope: "private",
      body: draft.body,
    });
    await expect(page.getByLabel("タイトル", { exact: true })).toHaveValue(
      title,
    );
    await expect(page.locator(".tiptap img")).toHaveCount(2);
    await page.unroute(uploadPattern);
    await page.getByRole("button", { name: "公開する", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "公開する", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("公開状態")).toHaveText("公開中コアメンバー");
    const visible = await viewer
      .from("documents")
      .select("*")
      .eq("id", draft.id)
      .single();
    if (visible.error) throw visible.error;
    expect(visible.data).toMatchObject({
      publication_state: "published",
      scope: "core",
    });
    expect(
      (await viewer.storage.from("study-images").download(image)).error,
    ).toBeNull();
    const copies = await admin
      .from("documents")
      .select("id")
      .eq("owner", userId)
      .eq("title", title);
    expect(copies.data).toHaveLength(1);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await page.screenshot({
      path: "/tmp/pokeca-item146-real-published-375.png",
      fullPage: true,
    });
  } finally {
    await admin.from("profiles").update({ role: "guest" }).eq("id", userId);
    await admin.auth.admin.deleteUser(viewerId);
  }
});
