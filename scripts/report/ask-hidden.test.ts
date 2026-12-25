import { PassThrough } from "node:stream";

import { describe, expect, it } from "vitest";

import { askHidden } from "./ask-hidden.ts";
import { ReportError } from "./report-error.ts";

function terminal() {
  const input = new PassThrough();
  const output = new PassThrough();
  const shown: string[] = [];
  output.on("data", (chunk) => shown.push(String(chunk)));
  return { input, output, shown: () => shown.join("") };
}

describe("askHidden", () => {
  it("gives what was typed, and never shows it", async () => {
    const { input, output, shown } = terminal();
    const answer = askHidden("The code:", { input, output });
    for (const key of [..." 48291735 ", "\r"]) input.write(key);
    expect(await answer).toBe("48291735");
    expect(shown()).toContain("The code:");
    expect(shown()).not.toMatch(/[0-9]/);
  });

  it("stops at Ctrl+C", async () => {
    const { input, output, shown } = terminal();
    const answer = askHidden("The code:", { input, output });
    input.write("4829");
    input.write("\u0003");
    await expect(answer).rejects.toThrow(ReportError);
    expect(shown()).not.toContain("4829");
  });
});
