import { expect, type Page } from "@playwright/test";
export async function openConversationContext(page: Page, practiceId: string) {
  const url = new URL(page.url());
  const id = url.hash.split("/").at(-1)!;
  const hash = practiceId
    ? `#/practices/${practiceId}/studies/${id}`
    : `#/studies/${id}`;
  if (url.hash === hash) return;
  url.hash = hash;
  await page.goto(url.href);
  await expect(page.locator(".comment-pane")).toHaveAttribute(
    "data-comment-context",
    practiceId || "base",
  );
  if ((page.viewportSize()?.width ?? 1440) < 1000)
    await page
      .getByRole("button", { name: "コメントを開く", exact: true })
      .click();
}
