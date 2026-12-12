import { notFound, redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { catchConnectionLoss, formText } from "./connection";

type State = { name: string; error?: string; connectionLost?: true };

// Stand-ins for the browser (client/connection.ts): navigator.onLine, and
// fetch for the check before each request, which the server answers unless a
// test says otherwise. Fake timers keep the recheck from running later.
let navigator: { onLine: boolean };
let fetch: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  navigator = { onLine: true };
  fetch = vi.fn(async () => new Response(null));
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

// What the browser's fetch() throws when the connection drops.
const dropped = () => new TypeError("Failed to fetch");

describe("catchConnectionLoss", () => {
  const formData = new FormData();
  formData.set("name", "ليلى");

  it("returns the action's answer when the request gets through", async () => {
    const action = catchConnectionLoss(async (_: State, data: FormData) => ({
      name: formText(data, "name"),
      error: "name-taken",
    }));
    await expect(
      action({ name: "", connectionLost: true }, formData),
    ).resolves.toEqual({ name: "ليلى", error: "name-taken" });
  });

  it("marks a dropped connection and keeps what keep returns", async () => {
    const action = catchConnectionLoss<State, [FormData]>(
      async () => {
        throw dropped();
      },
      (_, data) => ({ name: formText(data, "name") }),
    );
    await expect(
      action({ name: "", error: "name-empty" }, formData),
    ).resolves.toEqual({ name: "ليلى", connectionLost: true });
  });

  it("keeps the last state when there's no keep", async () => {
    const action = catchConnectionLoss<State, []>(async () => {
      throw dropped();
    });
    await expect(action({ name: "سامي" })).resolves.toEqual({
      name: "سامي",
      connectionLost: true,
    });
  });

  it("doesn't send the request when the phone is offline", async () => {
    navigator.onLine = false;
    const request = vi.fn(async (state: State) => state);
    const action = catchConnectionLoss<State, [FormData]>(
      request,
      (_, data) => ({
        name: formText(data, "name"),
      }),
    );
    await expect(action({ name: "" }, formData)).resolves.toEqual({
      name: "ليلى",
      connectionLost: true,
    });
    expect(request).not.toHaveBeenCalled();
  });

  it("doesn't send the request when the server doesn't answer the check", async () => {
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    const request = vi.fn(async (state: State) => state);
    const action = catchConnectionLoss<State, []>(request);
    await expect(action({ name: "سامي" })).resolves.toEqual({
      name: "سامي",
      connectionLost: true,
    });
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ["a redirect", () => thrownBy(() => redirect("/teacher"))],
    ["a not-found", () => thrownBy(() => notFound())],
    ["a server failure", () => new Error("server failure")],
  ])("throws %s again", async (_, make) => {
    const error = make();
    const action = catchConnectionLoss<State, []>(async () => {
      throw error;
    });
    await expect(action({ name: "" })).rejects.toBe(error);
  });
});

describe("formText", () => {
  it("reads a text field, and gives an empty text for a missing one or a file", () => {
    const data = new FormData();
    data.set("name", "ليلى");
    data.set("photo", new Blob(["x"]), "photo.png");
    expect(formText(data, "name")).toBe("ليلى");
    expect(formText(data, "grade")).toBe("");
    expect(formText(data, "photo")).toBe("");
  });
});
