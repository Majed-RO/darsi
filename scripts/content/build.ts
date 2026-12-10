// The content build (ADR 007): reads a content root, checks everything in it,
// and gives what the app uses: the catalog of subjects and grades, and one
// bundle per unit with its compiled lessons and content version.
//
// The layout it expects:
//
//   LICENSE.md                                   the content's license
//   <curriculum>/<subject>/subject.ts
//   <curriculum>/<subject>/grade-<n>/grade.ts      its units, in teaching order
//   <curriculum>/<subject>/grade-<n>/<unit>/unit.ts
//   …/<unit>/skills/<skill>/lesson.md
//   …/<unit>/assets/<name>.svg                   optional
//
// Names starting with "." or "_" are skipped at every level, so a content
// repo can keep its own files (.github/, _prompts/) beside the content, and
// files at the root (a README) are left alone. Anything else that doesn't fit
// the layout is reported, so a misplaced or misnamed file can't be silently
// left out.

import type { Dirent } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

import type { z } from "zod";

import {
  type Catalog,
  gradeFileSchema,
  gradeFromFolder,
  ID_PATTERN,
  idSchema,
  subjectFileSchema,
  type UnitBundle,
  type UnitData,
  unitFileSchema,
} from "../../domain/content.ts";
import {
  type SkillMapProblem,
  skillMapProblems,
} from "../../domain/skill-map.ts";
import { compileLesson } from "./lesson.ts";
import { type ContentFile, contentVersion } from "./version.ts";

export type BuildOptions = {
  /** The content root's folder. */
  root: string;
  /** Whether units that aren't published are built too (all but production). */
  includeDrafts: boolean;
};

/** Something wrong in the content: the file, relative to the root, and where. */
export type ContentProblem = { file: string; line?: number; message: string };

export type BuiltContent = { catalog: Catalog; bundles: UnitBundle[] };

export type BuildResult =
  ({ ok: true } & BuiltContent) | { ok: false; problems: ContentProblem[] };

const LICENSE = "LICENSE.md";
const SUBJECT_FILE = "subject.ts";
const GRADE_FILE = "grade.ts";
const UNIT_FILE = "unit.ts";
const LESSON_FILE = "lesson.md";
const SKILLS = "skills";
const ASSETS = "assets";
const ASSET_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.svg$/;

export async function buildContent(
  options: BuildOptions,
): Promise<BuildResult> {
  const { root } = options;
  const problems: ContentProblem[] = [];
  const report = (path: string, message: string, line?: number) =>
    problems.push({ file: relative(root, path) || ".", line, message });

  const catalog: Catalog = { subjects: [] };
  const bundles: UnitBundle[] = [];

  const rootEntries = await entriesOf(root);
  if (!rootEntries.some((entry) => entry.isFile() && entry.name === LICENSE)) {
    report(join(root, LICENSE), "the content root needs its license file");
  }

  for (const curriculum of rootEntries.filter((e) => e.isDirectory())) {
    const curriculumPath = join(root, curriculum.name);
    if (!isId(curriculum.name)) {
      report(curriculumPath, notAnId("a curriculum's folder"));
      continue;
    }
    for (const subject of await entriesOf(curriculumPath)) {
      const subjectPath = join(curriculumPath, subject.name);
      if (!subject.isDirectory()) {
        report(subjectPath, "a curriculum's folder holds only subject folders");
      } else if (!isId(subject.name)) {
        report(subjectPath, notAnId("a subject's folder"));
      } else {
        await buildSubject(curriculum.name, subject.name, subjectPath);
      }
    }
  }

  async function buildSubject(
    curriculum: string,
    subject: string,
    path: string,
  ): Promise<void> {
    const entries = await entriesOf(path);
    const file = join(path, SUBJECT_FILE);
    let title: string | undefined;
    if (entries.some((e) => e.isFile() && e.name === SUBJECT_FILE)) {
      title = (await loadData(file, subjectFileSchema, report))?.title;
    } else {
      report(file, `a subject's folder needs its ${SUBJECT_FILE}`);
    }

    for (const entry of entries) {
      const entryPath = join(path, entry.name);
      if (entry.isFile() && entry.name === SUBJECT_FILE) continue;
      const grade = entry.isDirectory()
        ? gradeFromFolder(entry.name)
        : undefined;
      if (grade === undefined) {
        report(
          entryPath,
          `a subject's folder holds its ${SUBJECT_FILE} and grade folders named grade-1 to grade-12`,
        );
        continue;
      }
      const units = await buildGrade(curriculum, subject, grade, entryPath);
      if (title !== undefined) {
        catalog.subjects.push({ curriculum, subject, grade, title, units });
      }
    }
  }

  async function buildGrade(
    curriculum: string,
    subject: string,
    grade: number,
    path: string,
  ): Promise<Catalog["subjects"][number]["units"]> {
    const entries = await entriesOf(path);
    const gradeFile = join(path, GRADE_FILE);
    const folders: string[] = [];
    for (const entry of entries) {
      const entryPath = join(path, entry.name);
      if (entry.isFile() && entry.name === GRADE_FILE) continue;
      if (!entry.isDirectory()) {
        report(
          entryPath,
          `a grade's folder holds only its ${GRADE_FILE} and unit folders`,
        );
      } else if (!isId(entry.name)) {
        report(entryPath, notAnId("a unit's folder"));
      } else {
        folders.push(entry.name);
      }
    }

    // The teaching order, from grade.ts. A grade without units may leave it
    // out, so a new grade's empty folder builds.
    let order: string[] | undefined;
    if (entries.some((e) => e.isFile() && e.name === GRADE_FILE)) {
      order = (await loadData(gradeFile, gradeFileSchema, report))?.units;
    } else if (folders.length > 0) {
      report(
        gradeFile,
        `a grade's folder with units needs its ${GRADE_FILE}, listing them in teaching order`,
      );
    }
    let sequence = folders;
    if (order) {
      const listed = new Set<string>();
      for (const id of order) {
        if (listed.has(id)) {
          report(gradeFile, `the unit "${id}" is listed twice`);
        } else if (!folders.includes(id)) {
          report(gradeFile, `the unit "${id}" is listed but has no folder`);
        }
        listed.add(id);
      }
      for (const folder of folders) {
        if (!listed.has(folder)) {
          report(
            join(path, folder),
            `this unit's folder isn't listed in ${GRADE_FILE}`,
          );
        }
      }
      // Unlisted units are built too, so their own problems are reported.
      sequence = [
        ...[...listed].filter((id) => folders.includes(id)),
        ...folders.filter((folder) => !listed.has(folder)),
      ];
    }

    const units: Catalog["subjects"][number]["units"] = [];
    for (const unit of sequence) {
      const place = { curriculum, subject, grade, unit };
      const bundle = await buildUnit(place, join(path, unit));
      if (bundle && (bundle.published || options.includeDrafts)) {
        bundles.push(bundle);
        units.push({
          unit: bundle.unit,
          title: bundle.title,
          published: bundle.published,
        });
      }
    }
    return units;
  }

  async function buildUnit(
    place: Pick<UnitBundle, "curriculum" | "subject" | "grade" | "unit">,
    path: string,
  ): Promise<UnitBundle | undefined> {
    const before = problems.length;
    const entries = await entriesOf(path);
    const unitFile = join(path, UNIT_FILE);
    let unit: UnitData | undefined;
    if (entries.some((e) => e.isFile() && e.name === UNIT_FILE)) {
      unit = await loadData(unitFile, unitFileSchema, report);
    } else {
      report(unitFile, `a unit's folder needs its ${UNIT_FILE}`);
    }

    for (const entry of entries) {
      const known =
        (entry.isFile() && entry.name === UNIT_FILE) ||
        (entry.isDirectory() &&
          (entry.name === SKILLS || entry.name === ASSETS));
      if (!known) {
        report(
          join(path, entry.name),
          `a unit's folder holds only ${UNIT_FILE}, ${SKILLS}/ and ${ASSETS}/`,
        );
      }
    }

    const assets = await readAssets(join(path, ASSETS));
    const skillFolders = (
      await entriesOf(join(path, SKILLS), { optional: true })
    ).map((entry) => {
      if (!entry.isDirectory()) {
        report(
          join(path, SKILLS, entry.name),
          `${SKILLS}/ holds only skill folders`,
        );
      }
      return entry.name;
    });
    if (!unit) return undefined;

    for (const problem of skillMapProblems(unit.skills)) {
      report(unitFile, describeSkillMapProblem(problem));
    }
    for (const folder of skillFolders) {
      if (!unit.skills.some((skill) => skill.id === folder)) {
        report(
          join(path, SKILLS, folder),
          `this skill's folder isn't listed in ${UNIT_FILE}`,
        );
      }
    }

    const skills: UnitBundle["skills"] = [];
    for (const skill of unit.skills) {
      const lessonPath = join(path, SKILLS, skill.id, LESSON_FILE);
      const lesson = await buildLesson(lessonPath, unit, assets);
      if (lesson) skills.push({ ...skill, lesson });
    }
    if (problems.length > before) return undefined;

    return {
      ...place,
      title: unit.title,
      published: unit.published,
      contentVersion: contentVersion(await filesOf(path)),
      skills,
    };
  }

  async function buildLesson(
    path: string,
    unit: UnitData,
    assets: ReadonlyMap<string, Uint8Array>,
  ): Promise<UnitBundle["skills"][number]["lesson"] | undefined> {
    let markdown: string;
    try {
      markdown = await readFile(path, "utf8");
    } catch (error) {
      if (!hasCode(error, "ENOENT") && !hasCode(error, "ENOTDIR")) throw error;
      report(
        path,
        `each skill listed in ${UNIT_FILE} needs a folder with its ${LESSON_FILE}`,
      );
      return undefined;
    }
    const compiled = compileLesson(markdown, (name) => assets.get(name));
    if (!compiled.ok) {
      for (const { line, message } of compiled.problems)
        report(path, message, line);
      return undefined;
    }
    if (unit.published && !compiled.reviewed) {
      report(
        path,
        "the unit is published, so every lesson must be reviewed (reviewed: true)",
        1,
      );
    }
    return compiled.lesson;
  }

  async function readAssets(path: string): Promise<Map<string, Uint8Array>> {
    const assets = new Map<string, Uint8Array>();
    for (const entry of await entriesOf(path, { optional: true })) {
      if (entry.isFile() && ASSET_NAME.test(entry.name)) {
        assets.set(entry.name, await readFile(join(path, entry.name)));
      } else {
        report(
          join(path, entry.name),
          `${ASSETS}/ holds only SVG pictures, named like "number-line.svg"`,
        );
      }
    }
    return assets;
  }

  if (problems.length > 0) return { ok: false, problems };

  catalog.subjects.sort(
    (a, b) =>
      compare(a.curriculum, b.curriculum) ||
      compare(a.subject, b.subject) ||
      a.grade - b.grade,
  );
  return { ok: true, catalog, bundles };
}

/**
 * Writes the build's output: `catalog.json`, each unit's bundle at
 * `units/<curriculum>/<subject>/grade-<n>/<unit>.json`, and every bundle in
 * `units.json`. The folder is written
 * beside the old one, then swapped in, so a reader never sees half of it.
 * Each run works in its own folder beside it, so two builds running at once
 * (say `pnpm test` and `pnpm test:int`) never remove each other's files; the
 * last one to swap in wins.
 */
export async function writeContent(
  out: string,
  built: BuiltContent,
): Promise<void> {
  const work = await mkdtemp(`${out}.next-`);
  try {
    const next = join(work, "new");
    await writeOutput(next, built);
    await swapIn(next, out, work);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function writeOutput(next: string, built: BuiltContent): Promise<void> {
  await mkdir(next);
  await writeFile(join(next, "catalog.json"), JSON.stringify(built.catalog));
  // Every unit in one file, which the practice page passes to the phone.
  await writeFile(join(next, "units.json"), JSON.stringify(built.bundles));
  for (const bundle of built.bundles) {
    const folder = join(
      next,
      "units",
      bundle.curriculum,
      bundle.subject,
      `grade-${bundle.grade}`,
    );
    await mkdir(folder, { recursive: true });
    await writeFile(
      join(folder, `${bundle.unit}.json`),
      JSON.stringify(bundle),
    );
  }
}

/**
 * Replaces `out` with `next`. A folder can't be renamed over another that
 * isn't empty, so the old one is first moved into this run's own `work`
 * folder (a rename, so another build never sees it half removed); if another
 * build swaps its own in between, this one tries again.
 */
async function swapIn(next: string, out: string, work: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(out, join(work, `old-${attempt}`));
    } catch (error) {
      // Another build moved it away first, or this is the first build.
      if (!hasCode(error, "ENOENT")) throw error;
    }
    try {
      await rename(next, out);
      return;
    } catch (error) {
      const taken = hasCode(error, "ENOTEMPTY") || hasCode(error, "EEXIST");
      // Each lost try is another build's success, so this covers 20 at once.
      if (!taken || attempt === 20) throw error;
    }
  }
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

/**
 * A folder's entries, sorted by name, without the skipped ones. Only an
 * optional folder (a unit's `skills/` or `assets/`) may be missing, or be a
 * file, which the caller reports. Any other error stops the build, such as no
 * permission, or a folder found a moment ago that's gone (the content changed
 * during the build), so content can't be left out silently.
 */
async function entriesOf(
  path: string,
  { optional = false } = {},
): Promise<Dirent[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(path, { withFileTypes: true });
  } catch (error) {
    const missing = hasCode(error, "ENOENT") || hasCode(error, "ENOTDIR");
    if (optional && missing) return [];
    throw error;
  }
  return entries
    .filter(
      (entry) => !entry.name.startsWith(".") && !entry.name.startsWith("_"),
    )
    .sort((a, b) => compare(a.name, b.name));
}

/** Every file in a unit's folder, for its content version. */
async function filesOf(unitPath: string): Promise<ContentFile[]> {
  const entries = await readdir(unitPath, {
    withFileTypes: true,
    recursive: true,
  });
  return Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const full = join(entry.parentPath, entry.name);
        return {
          path: relative(unitPath, full).split(sep).join("/"),
          bytes: await readFile(full),
        };
      }),
  );
}

/** Loads a `.ts` file's default export and checks it against its schema. */
async function loadData<T>(
  path: string,
  schema: z.ZodType<T>,
  report: (path: string, message: string) => void,
): Promise<T | undefined> {
  let value: unknown;
  try {
    const loaded = (await import(pathToFileURL(path).href)) as {
      default?: unknown;
    };
    value = loaded.default;
  } catch (error) {
    report(path, `can't be loaded: ${String(error)}`);
    return undefined;
  }
  if (value === undefined) {
    report(path, "needs a default export: export default { … } satisfies …");
    return undefined;
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const where = issue.path.map(String).join(".");
      report(path, `${where ? `${where}: ` : ""}${issue.message}`);
    }
    return undefined;
  }
  return parsed.data;
}

function describeSkillMapProblem(problem: SkillMapProblem): string {
  switch (problem.kind) {
    case "duplicate":
      return `the skill "${problem.skill}" is listed twice`;
    case "missing-prerequisite":
      return `the skill "${problem.skill}" needs "${problem.prerequisite}", which isn't in this unit`;
    case "repeated-prerequisite":
      return `the skill "${problem.skill}" names "${problem.prerequisite}" twice as a prerequisite`;
    case "cycle":
      return `these skills depend on each other in a circle: ${[...problem.skills, problem.skills[0]].join(" → ")}`;
  }
}

const isId = (name: string) => idSchema.safeParse(name).success;

const notAnId = (what: string) =>
  `${what} must be named in lower case, with digits and "-" between words (${ID_PATTERN.source})`;

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
