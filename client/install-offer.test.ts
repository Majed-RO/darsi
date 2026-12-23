import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let browser: EventTarget;

/** The browser offers to install Darsi; the student answers this way. */
function offerInstall(answer: () => Promise<{ outcome: string }>) {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  const prompt = vi.fn(answer);
  browser.dispatchEvent(Object.assign(event, { prompt }));
  return { event, prompt };
}

beforeEach(() => {
  browser = new EventTarget();
  vi.stubGlobal("window", browser);
  // The module listens from the moment it loads: a new page each time.
  vi.resetModules();
});

afterEach(() => vi.unstubAllGlobals());

describe("the browser's offer to install Darsi", () => {
  it("is none until the browser makes one, which replaces its own bar", async () => {
    const { install, installOffer } = await import("./install-offer");
    expect(installOffer()).toBe("none");
    await install();
    expect(installOffer()).toBe("none");

    const { event, prompt } = offerInstall(async () => ({
      outcome: "accepted",
    }));
    expect(event.defaultPrevented).toBe(true);
    expect(installOffer()).toBe("offered");
    // Only a tap opens the window.
    expect(prompt).not.toHaveBeenCalled();
  });

  it("is accepted once the student agrees", async () => {
    const { install, installOffer } = await import("./install-offer");
    const { prompt } = offerInstall(async () => ({ outcome: "accepted" }));
    await install();
    expect(prompt).toHaveBeenCalledOnce();
    expect(installOffer()).toBe("accepted");
  });

  it("is gone once the student closes the window, until the next one", async () => {
    const { install, installOffer } = await import("./install-offer");
    const { prompt } = offerInstall(async () => ({ outcome: "dismissed" }));
    await install();
    expect(installOffer()).toBe("none");
    // It works once: another tap doesn't use it again.
    await install();
    expect(prompt).toHaveBeenCalledOnce();

    offerInstall(async () => ({ outcome: "accepted" }));
    expect(installOffer()).toBe("offered");
  });

  it("is gone when the browser refuses to open the window", async () => {
    const { install, installOffer } = await import("./install-offer");
    offerInstall(() => Promise.reject(new Error("not allowed")));
    await install();
    expect(installOffer()).toBe("none");
  });

  it("keeps a new offer that came while the window was open", async () => {
    const { install, installOffer } = await import("./install-offer");
    offerInstall(async () => {
      offerInstall(async () => ({ outcome: "accepted" }));
      return { outcome: "dismissed" };
    });
    await install();
    expect(installOffer()).toBe("offered");
  });

  it("is accepted when Darsi is installed from the browser's menu", async () => {
    const { installOffer } = await import("./install-offer");
    offerInstall(async () => ({ outcome: "accepted" }));
    browser.dispatchEvent(new Event("appinstalled"));
    expect(installOffer()).toBe("accepted");
  });
});
