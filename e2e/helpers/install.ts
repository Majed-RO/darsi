import type { Page } from "@playwright/test";

/**
 * Makes the page the offer to install Darsi that Chrome makes on a phone,
 * which a test browser doesn't; `outcome` is what the student will answer in
 * the phone's install window.
 */
export async function offerInstall(
  page: Page,
  outcome: "accepted" | "dismissed",
): Promise<void> {
  await page.evaluate((outcome) => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(
      Object.assign(event, { prompt: async () => ({ outcome }) }),
    );
  }, outcome);
}
