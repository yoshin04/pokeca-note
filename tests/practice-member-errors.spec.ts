import { test, expect } from "@playwright/test";
const base = process.env.POKECA_UI_URL || "http://127.0.0.1:5187";
async function open(page: import("@playwright/test").Page, query = "") {
  await page.route("**/member-harness*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<div id="root"></div><script type="module">
import RefreshRuntime from '/@react-refresh';
RefreshRuntime.injectIntoGlobalHook(window);
window.$RefreshReg$ = () => {};
window.$RefreshSig$ = () => (type) => type;
window.__vite_plugin_react_preamble_installed__ = true;
</script><script type="module" src="/@vite/client"></script><script type="module" src="/tests/practice-member-harness.tsx"></script>`,
    }),
  );
  await page.goto(`${base}/member-harness${query}`);
  await page.locator(".participant-management > summary").click();
}
test("directory failure retry, partial add retry, cancellation error, parent Enter/IME", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole("alert")).toContainText("一覧通信エラー");
  await page.getByRole("button", { name: "会員一覧を再取得" }).click();
  const search = page.getByRole("searchbox");
  await search.press("Enter");
  await search.dispatchEvent("compositionstart");
  await search.dispatchEvent("keydown", {
    key: "Enter",
    code: "Enter",
    keyCode: 229,
    isComposing: true,
  });
  await search.dispatchEvent("compositionend");
  await expect(page.getByLabel("親フォーム送信")).toHaveText("0");
  await expect(page.getByLabel("追加要求")).toHaveText("0");
  await page.getByRole("checkbox", { name: /会員A/ }).check();
  await page.getByRole("checkbox", { name: /会員B/ }).check();
  await page
    .getByRole("button", { name: "選択した2人を追加する" })
    .evaluate((b) => {
      b.click();
      b.click();
      b.click();
    });
  await expect(
    page.getByText("参加者を追加中です…", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("1人は追加済みです。");
  await expect(page.getByRole("checkbox", { name: /会員B/ })).toBeChecked();
  await expect(page.getByLabel("追加要求")).toHaveText("2");
  await page.getByRole("button", { name: "選択した1人を追加する" }).click();
  await expect(
    page.getByText("1人を参加者に追加しました", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("追加要求")).toHaveText("3");
  const cancel = page
    .locator(".practice-member-current")
    .filter({ hasText: "会員B" })
    .getByRole("button");
  await cancel.click();
  await expect(page.getByRole("alert")).toContainText("取消通信エラー");
  await expect(page.getByRole("heading", { name: "参加者 2人" })).toBeVisible();
  await cancel.click();
  await expect(page.getByRole("heading", { name: "参加者 1人" })).toBeVisible();
  await expect(page.getByLabel("親フォーム送信")).toHaveText("0");
});
test("non-admin owner keeps UUID entry without directory request", async ({
  page,
}) => {
  await open(page, "?nonadmin=1");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.getByRole("textbox", { name: /参加者のユーザーUUID/ }).fill("a");
  await page
    .getByRole("textbox", { name: /参加者のユーザーUUID/ })
    .press("Enter");
  await expect(page.getByLabel("追加要求")).toHaveText("0");
  await page.getByRole("button", { name: "参加者を追加する" }).click();
  await expect(page.getByRole("heading", { name: "参加者 1人" })).toBeVisible();
  await expect(page.getByLabel("一覧要求")).toHaveText("0");
  await expect(page.getByLabel("親フォーム送信")).toHaveText("0");
});

test("member suspended since listing is deselected before any write", async ({
  page,
}) => {
  await open(page, "?suspend=1");
  await page.getByRole("button", { name: "会員一覧を再取得" }).click();
  await page.getByRole("checkbox", { name: /会員A/ }).check();
  await page.getByRole("button", { name: "選択した1人を追加する" }).click();
  await expect(page.getByRole("alert")).toContainText("選択を解除しました");
  await expect(page.getByRole("checkbox", { name: /会員A/ })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: /会員A/ })).not.toBeChecked();
  await expect(page.getByLabel("追加要求")).toHaveText("0");
});
