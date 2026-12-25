import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { ReportError } from "./report-error.ts";

type Terminal = {
  input: NodeJS.ReadableStream;
  output: NodeJS.WritableStream;
};

/**
 * Asks for something secret in the terminal, and shows nothing of what's
 * typed or pasted, as a password prompt does.
 */
export async function askHidden(
  question: string,
  { input, output }: Terminal = {
    input: process.stdin,
    output: process.stdout,
  },
): Promise<string> {
  output.write(`${question}\n(it isn't shown as you type or paste it) `);
  // The line editor writes back every key it reads, so it writes to nowhere.
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  const lines = createInterface({
    input,
    output: nowhere,
    terminal: true,
    historySize: 0,
  });
  try {
    return await new Promise<string>((resolve, reject) => {
      lines.once("line", (line) => resolve(line.trim()));
      // Ctrl+C, or the end of the input.
      lines.once("close", () => reject(new ReportError("Stopped.")));
    });
  } finally {
    lines.close();
    output.write("\n");
  }
}
