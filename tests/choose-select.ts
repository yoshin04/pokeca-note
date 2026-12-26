import { revealControl } from "./reveal-control";
import type { Locator, Page } from "@playwright/test";
/** Exercise the visible selection surface while retaining native-list compatibility. */
export async function chooseSelect(
  control: Locator,
  choice: string | { value?: string; label?: string; index?: number },
) {
  await revealControl(control);
  if (await control.evaluate((element) => element.tagName === "SELECT")) {
    await control.selectOption(choice);
    return;
  }
  const native = control.locator("..").locator("select");
  const match = await native.evaluate(
    (element: HTMLSelectElement, requested) => {
      const choices = Array.from(element.options);
      const option =
        typeof requested === "string"
          ? choices.find((option) => option.value === requested)
          : requested.index !== undefined
            ? choices[requested.index]
            : choices.find((option) =>
                requested.value !== undefined
                  ? option.value === requested.value
                  : option.label === requested.label,
              );
      return option ? { value: option.value, label: option.label } : null;
    },
    choice,
  );
  if (!match) throw Error("Test selection is not present in the control");
  await control.click();
  await control
    .page()
    .getByRole("dialog")
    .locator(`[role="option"][data-value=${JSON.stringify(match.value)}]`)
    .click();
}

export async function choosePokemon(page: Page, query: string, name: string) {
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) {
    await dialog.getByRole("searchbox", { name: "候補を検索" }).fill(query);
    await dialog.getByRole("option", { name, exact: true }).click();
  } else {
    await page.getByLabel("日本語名でポケモンを検索").fill(query);
    await page
      .getByRole("button", { name: `${name}を代表に選ぶ`, exact: true })
      .click();
  }
}
