import { afterEach, describe, expect, it, vi } from "vitest";

import { oneTabAtATime } from "./one-tab-at-a-time";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("oneTabAtATime", () => {
  it("runs the work under the browser's lock of that name", async () => {
    const request = vi.fn((_name: string, work: () => Promise<string>) =>
      work(),
    );
    vi.stubGlobal("navigator", { locks: { request } });

    expect(await oneTabAtATime("sign-in", async () => "done")).toBe("done");
    expect(request).toHaveBeenCalledWith("sign-in", expect.any(Function));
  });

  it("runs the work at once in a browser without locks", async () => {
    vi.stubGlobal("navigator", {});

    expect(await oneTabAtATime("sign-in", async () => "done")).toBe("done");
  });

  it("passes the work's failure on", async () => {
    vi.stubGlobal("navigator", {});

    await expect(
      oneTabAtATime("sign-in", () => Promise.reject(new Error("no"))),
    ).rejects.toThrow("no");
  });
});
