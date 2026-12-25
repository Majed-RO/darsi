import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { saveReport } from "./save.ts";

let project: string;
beforeEach(async () => {
  project = await mkdtemp(join(tmpdir(), "darsi-report-"));
});
afterEach(() => rm(project, { recursive: true, force: true }));

describe("saveReport", () => {
  it("saves in private/evaluation, and never over another report", async () => {
    const first = await saveReport(project, "2027-01-10", "one");
    const second = await saveReport(project, "2027-01-10", "two");
    expect([first, second]).toEqual([
      "private/evaluation/report-2027-01-10.md",
      "private/evaluation/report-2027-01-10-2.md",
    ]);
    expect(await readFile(join(project, first), "utf8")).toBe("one");
    expect(await readFile(join(project, second), "utf8")).toBe("two");
  });

  it("refuses a folder that's a link to somewhere else", async () => {
    await mkdir(join(project, "docs"));
    await mkdir(join(project, "private"));
    await symlink(join(project, "docs"), join(project, "private/evaluation"));
    await expect(saveReport(project, "2027-01-10", "one")).rejects.toThrow(
      "is a link",
    );
    expect(await readdir(join(project, "docs"))).toEqual([]);
  });
});
