import { afterEach, describe, expect, it, vi } from "vitest";

import {
  noteSessionEnded,
  SESSION_ENDED_KEY,
  takeSessionEnded,
} from "./session-ended";

/** A stand-in for the tab's sessionStorage. */
function storage(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the ended session's note", () => {
  it("passes the student on once", () => {
    const tab = storage();
    vi.stubGlobal("sessionStorage", tab);

    noteSessionEnded("student-laila");
    expect(tab.getItem(SESSION_ENDED_KEY)).toBe("student-laila");

    expect(takeSessionEnded()).toBe("student-laila");
    expect(takeSessionEnded()).toBeUndefined();
  });

  it("notes nothing, and finds nothing, without storage", () => {
    const refusing = {
      getItem: () => {
        throw new Error("The storage is blocked");
      },
      setItem: () => {
        throw new Error("The storage is blocked");
      },
      removeItem: () => {
        throw new Error("The storage is blocked");
      },
    };
    vi.stubGlobal("sessionStorage", refusing);

    expect(() => noteSessionEnded("student-laila")).not.toThrow();
    expect(takeSessionEnded()).toBeUndefined();
  });
});
