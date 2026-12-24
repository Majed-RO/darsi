import { afterEach, describe, expect, it, vi } from "vitest";

import { switchToUpdate, UPDATE_LIMIT_MS } from "./update";
import { isUpdateRequest } from "./update-request";

/**
 * The browser's service workers, as a page sees them: whether the page came
 * from the phone's copy, and a downloaded version, if any, which does as
 * `onRequest` says when it's asked to take over.
 */
function browser({
  fromPhone = true,
  onRequest,
}: {
  fromPhone?: boolean;
  onRequest?: (answer: (alone: boolean) => void, takeOver: () => void) => void;
}) {
  const events = new EventTarget();
  const waiting = {
    postMessage: vi.fn((message: unknown, [port]: MessagePort[]) => {
      expect(isUpdateRequest(message)).toBe(true);
      onRequest?.(
        (alone) => port!.postMessage(alone),
        () => events.dispatchEvent(new Event("controllerchange")),
      );
    }),
  };
  const getRegistration = vi.fn(() =>
    Promise.resolve({ waiting: onRequest ? waiting : null }),
  );
  const workers = {
    controller: fromPhone ? {} : null,
    getRegistration,
    addEventListener: events.addEventListener.bind(events),
  } as unknown as ServiceWorkerContainer;
  return { workers, waiting, getRegistration };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("switchToUpdate", () => {
  it("is done once the downloaded version has taken over", async () => {
    const { workers, waiting } = browser({
      onRequest: (answer, takeOver) => {
        answer(true);
        setTimeout(takeOver, 10);
      },
    });

    expect(await switchToUpdate(workers)).toBe(true);
    expect(waiting.postMessage).toHaveBeenCalledOnce();
  });

  it("doesn't miss a version that takes over before its answer arrives", async () => {
    const { workers } = browser({
      onRequest: (answer, takeOver) => {
        takeOver();
        answer(true);
      },
    });

    expect(await switchToUpdate(workers)).toBe(true);
  });

  it("opens at once when Darsi is open in another page", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { workers } = browser({ onRequest: (answer) => answer(false) });

    // No time passes on the clock, so it isn't the limit that ends it.
    expect(await switchToUpdate(workers)).toBe(false);
  });

  it("opens at once when nothing new is on the phone", async () => {
    expect(await switchToUpdate(browser({}).workers)).toBe(false);
  });

  it("doesn't ask on a page that came from the server, or without service workers", async () => {
    const { workers, getRegistration } = browser({
      fromPhone: false,
      onRequest: (answer) => answer(true),
    });

    expect(await switchToUpdate(workers)).toBe(false);
    expect(getRegistration).not.toHaveBeenCalled();
    expect(await switchToUpdate(undefined)).toBe(false);
  });

  it.each([
    ["never answers", () => {}],
    [
      "agrees, then never takes over",
      (answer: (alone: boolean) => void) => answer(true),
    ],
  ])("opens after 3 seconds when the new version %s", async (_, onRequest) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { workers } = browser({ onRequest });
    const done = vi.fn<(switched: boolean) => void>();
    void switchToUpdate(workers).then(done);

    await vi.advanceTimersByTimeAsync(UPDATE_LIMIT_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("doesn't ask once the page has opened", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { workers, waiting, getRegistration } = browser({
      onRequest: (answer) => answer(true),
    });
    getRegistration.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ waiting }), UPDATE_LIMIT_MS + 1000),
        ),
    );
    const switched = switchToUpdate(workers);

    await vi.advanceTimersByTimeAsync(UPDATE_LIMIT_MS);
    expect(await switched).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(waiting.postMessage).not.toHaveBeenCalled();
  });

  it("opens when the browser can't say what it has", async () => {
    const { workers, getRegistration } = browser({});
    getRegistration.mockRejectedValue(new Error("InvalidStateError"));

    expect(await switchToUpdate(workers)).toBe(false);
  });
});
