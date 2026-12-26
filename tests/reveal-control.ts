import type { Locator } from "@playwright/test";
/** Open optional controls through the same native disclosures as a reader. */
export async function revealControl(control: Locator) {
  const ancestors = await control.locator("xpath=ancestor::details").all();
  for (const details of ancestors.reverse()) {
    if (!(await details.getAttribute("open")) && (await details.getAttribute("open")) !== "")
      await details.locator(":scope > summary").click();
  }
}
