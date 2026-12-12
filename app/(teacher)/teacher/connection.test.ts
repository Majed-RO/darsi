import { notFound, redirect } from "next/navigation";
import { describe, expect, it } from "vitest";

import { catchConnectionLoss, formText, isConnectionLost } from "./connection";

type State = { name: string; error?: string; connectionLost?: true };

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

describe("isConnectionLost", () => {
  it("is true only for fetch's TypeError", () => {
    expect(isConnectionLost(dropped())).toBe(true);
    expect(isConnectionLost(new Error("server failure"))).toBe(false);
    expect(isConnectionLost(thrownBy(() => redirect("/teacher")))).toBe(false);
    expect(isConnectionLost(thrownBy(() => notFound()))).toBe(false);
    expect(isConnectionLost("failed")).toBe(false);
  });
});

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
