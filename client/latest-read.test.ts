import { describe, expect, it, vi } from "vitest";

import { latestRead } from "./latest-read";

/** A read the test finishes by hand, in any order. */
function controlledReads() {
  const pending: {
    resolve: (value: number) => void;
    reject: (error: Error) => void;
  }[] = [];
  const read = () =>
    new Promise<number>((resolve, reject) => {
      pending.push({ resolve, reject });
    });
  return { read, pending };
}

/** Lets finished reads deliver their results. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("latestRead", () => {
  it("shows a read's result", async () => {
    const { read, pending } = controlledReads();
    const show = vi.fn();
    const reader = latestRead(read, show);

    reader.refresh();
    pending[0]!.resolve(3);
    await settle();

    expect(show.mock.calls).toEqual([[3]]);
  });

  it("ignores an older read that finishes after a newer one", async () => {
    // For example: the first read started before a switch to another
    // student, and finished last.
    const { read, pending } = controlledReads();
    const show = vi.fn();
    const reader = latestRead(read, show);

    reader.refresh();
    reader.refresh();
    pending[1]!.resolve(0);
    await settle();
    pending[0]!.resolve(3);
    await settle();

    expect(show.mock.calls).toEqual([[0]]);
  });

  it("shows unknown when the latest read fails", async () => {
    const { read, pending } = controlledReads();
    const show = vi.fn();
    const reader = latestRead(read, show);

    reader.refresh();
    pending[0]!.resolve(3);
    await settle();
    reader.refresh();
    pending[1]!.reject(new Error("the store can't be read"));
    await settle();

    expect(show.mock.calls).toEqual([[3], [undefined]]);
  });

  it("never lets an older failure erase a newer result", async () => {
    const { read, pending } = controlledReads();
    const show = vi.fn();
    const reader = latestRead(read, show);

    reader.refresh();
    reader.refresh();
    pending[1]!.resolve(2);
    await settle();
    pending[0]!.reject(new Error("the store can't be read"));
    await settle();

    expect(show.mock.calls).toEqual([[2]]);
  });

  it("shows nothing once stopped, even for reads still running", async () => {
    const { read, pending } = controlledReads();
    const show = vi.fn();
    const reader = latestRead(read, show);

    reader.refresh();
    reader.stop();
    pending[0]!.resolve(3);
    await settle();

    expect(show).not.toHaveBeenCalled();
  });
});
