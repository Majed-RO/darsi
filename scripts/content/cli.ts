// `pnpm content:build`: checks the content root and writes what the app
// imports as `@content` into `.content/` (ADR 007). It prints every problem
// it finds, then fails, so one run shows everything to fix. With `--sample`,
// it builds the sample whatever CONTENT_DIR says (for the tests).

import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { buildContent, writeContent } from "./build.ts";
import { contentSettings } from "./settings.ts";

const OUT = ".content";

let settings;
try {
  settings = contentSettings(process.env, existsSync, {
    sample: process.argv.includes("--sample"),
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
const { root, includeDrafts, notice } = settings;
if (notice) console.warn(notice);
const result = await buildContent({ root: resolve(root), includeDrafts });

if (!result.ok) {
  console.error(
    `The content in ${root} has ${result.problems.length} problem(s):`,
  );
  for (const { file, line, message } of result.problems) {
    console.error(`  ${root}/${file}${line ? `:${line}` : ""}: ${message}`);
  }
  process.exit(1);
}

await writeContent(resolve(OUT), result);
const drafts = result.bundles.filter((bundle) => !bundle.published).length;
console.log(
  `Content from ${root}: ${result.catalog.subjects.length} subject grade(s), ` +
    `${result.bundles.length} unit(s) (${drafts} draft(s)${includeDrafts ? "" : ", drafts left out"}), written to ${OUT}/`,
);
