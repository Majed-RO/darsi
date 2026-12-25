// `pnpm report`: writes the evaluation report of one student's practice to
// `private/evaluation/` (ADR 022). With `--matches`, it shows each answer that
// matched a misconception on the screen instead, and saves nothing.
//
// It asks for the database address and the student's sign-in code without
// showing them, and takes neither as an argument: arguments stay in the
// shell's history.

import { existsSync } from "node:fs";

import { parseSignInCode } from "../../domain/sign-in-code.ts";
import { waitForDatabase, connectOnce } from "../deploy/wait-for-database.ts";
import { askHidden } from "./ask-hidden.ts";
import { loadContent } from "./content.ts";
import { isDatabaseAddress, readAnswers } from "./database.ts";
import { editorOf } from "./editor-terminal.ts";
import { reportText } from "./markdown.ts";
import { matchReview } from "./match-review.ts";
import { ReportError } from "./report-error.ts";
import { saveReport } from "./save.ts";

try {
  await run(process.argv.slice(2));
} catch (error) {
  // Only our own messages are sure to hold no address, code or answer.
  console.error(
    error instanceof ReportError
      ? error.message
      : `The report failed: ${error instanceof Error ? error.name : "unknown error"}.`,
  );
  process.exitCode = 1;
}

async function run(args: readonly string[]): Promise<void> {
  const showMatches = args[0] === "--matches";
  if (args.length > (showMatches ? 1 : 0)) {
    throw new ReportError(
      "The only option is --matches. The address and the code are asked for.",
    );
  }
  // A pipe, a log or a tool that runs commands isn't a terminal.
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new ReportError("Run this yourself, in a terminal.");
  }
  const editor = editorOf(process.env);
  if (editor) {
    throw new ReportError(
      `This is a terminal of ${editor}, whose extensions, AI ones among them, may read it. Use a terminal outside any editor: only those of VS Code and JetBrains are recognized.`,
    );
  }
  const root = process.env.CONTENT_DIR?.trim();
  if (!root || !existsSync(root)) {
    throw new ReportError(
      "Set CONTENT_DIR to the content the student practised, such as: CONTENT_DIR=content-sample pnpm report",
    );
  }
  const content = await loadContent(root);

  const url = await askHidden(
    "The database address, of the report's own user:",
  );
  if (!isDatabaseAddress(url)) {
    throw new ReportError("That isn't a PostgreSQL address.");
  }
  const code = parseSignInCode(await askHidden("The student's sign-in code:"));
  if (code === undefined) {
    throw new ReportError("That isn't a sign-in code: it has 8 digits.");
  }

  try {
    await waitForDatabase({ connect: () => connectOnce(url) });
  } catch {
    throw new ReportError("The database didn't answer.");
  }
  const { answers, unreadable } = await readAnswers(url, code);

  if (showMatches) {
    const matches = matchReview({ answers, ...content });
    console.log(
      [
        ...matches,
        `${matches.length} match(es). Nothing was saved, but this terminal may keep what it showed: close it when you're done.`,
      ].join("\n\n"),
    );
    return;
  }
  const date = new Date().toISOString().slice(0, 10);
  const path = await saveReport(
    process.cwd(),
    date,
    reportText({ answers, unreadable, ...content }),
  );
  console.log(`Saved ${path}. Don't share it, nor give it to an AI.`);
}
