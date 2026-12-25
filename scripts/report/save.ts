import { mkdir, realpath, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import { ReportError } from "./report-error.ts";

/** Where the reports go: a folder Git ignores. There's no way to choose. */
const FOLDER = ["private", "evaluation"];

/**
 * Saves a report in `private/evaluation/`, never over another one, and gives
 * its path in the project.
 *
 * @param project the project's folder.
 * @param date the day the report is made, as `2026-12-25`.
 */
export async function saveReport(
  project: string,
  date: string,
  text: string,
): Promise<string> {
  const folder = join(project, ...FOLDER);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  // A link could lead somewhere Git doesn't ignore, or a shared folder.
  const real = relative(await realpath(project), await realpath(folder));
  if (real !== FOLDER.join(sep)) {
    throw new ReportError(
      `${FOLDER.join("/")} is a link to another folder, so nothing was saved.`,
    );
  }
  for (let n = 1; ; n++) {
    const name = `report-${date}${n > 1 ? `-${n}` : ""}.md`;
    try {
      await writeFile(join(folder, name), text, { flag: "wx", mode: 0o600 });
      return [...FOLDER, name].join("/");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}
