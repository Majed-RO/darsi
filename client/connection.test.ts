import { notFound, redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  isConnectionLost,
  isOffline,
  OfflineError,
  unlessOffline,
} from "./connection";

// A stand-in for the browser's navigator.onLine.
let navigator: { onLine: boolean };

beforeEach(() => {
  navigator = { onLine: true };
  vi.stubGlobal("navigator", navigator);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What a Next.js function that works by throwing throws. */
function thrownBy(call: () => void): unknown {
  try {
    call();
  } catch (error) {
    return error;
  }
  throw new Error("expected a throw");
}

describe("isOffline", () => {
  it("follows navigator.onLine", () => {
    expect(isOffline()).toBe(false);
    navigator.onLine = false;
    expect(isOffline()).toBe(true);
  });
});

describe("unlessOffline", () => {
  it("gives the request's answer", async () => {
    await expect(unlessOffline(async () => "answer")).resolves.toBe("answer");
  });

  it("passes the request's failure on", async () => {
    const failure = new Error("server failure");
    await expect(
      unlessOffline(async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
  });

  it("doesn't send the request when the phone is offline", async () => {
    navigator.onLine = false;
    const request = vi.fn(async () => "answer");
    await expect(unlessOffline(request)).rejects.toBeInstanceOf(OfflineError);
    expect(request).not.toHaveBeenCalled();
  });
});

describe("isConnectionLost", () => {
  it("is true for an offline phone and fetch's TypeError only", () => {
    expect(isConnectionLost(new OfflineError())).toBe(true);
    expect(isConnectionLost(new TypeError("Failed to fetch"))).toBe(true);
    expect(isConnectionLost(new Error("server failure"))).toBe(false);
    expect(isConnectionLost(thrownBy(() => redirect("/teacher")))).toBe(false);
    expect(isConnectionLost(thrownBy(() => notFound()))).toBe(false);
    expect(isConnectionLost("failed")).toBe(false);
  });
});
