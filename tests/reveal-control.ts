import type { Locator } from "@playwright/test";
/** Open optional controls through the same native disclosures as a reader. */
export async function revealControl(control: Locator) {
  // Save feedback may precede the destination render; inspect its disclosures only after attachment.
  await control.waitFor({ state: "attached" });
  const ancestors = await control.locator("xpath=ancestor::details").all();
  for (const details of ancestors.reverse()) {
    if (
      !(await details.getAttribute("open")) &&
      (await details.getAttribute("open")) !== ""
    )
      await details.locator(":scope > summary").click();
  }
}
