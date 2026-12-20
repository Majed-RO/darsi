// The content build (ADR 007): reads a content root, checks everything in it,
// and gives what the app uses: the catalog of subjects and grades, and one
// bundle per unit with its compiled lessons and content version.
//
// The layout it expects:
//
//   LICENSE.md                                   the content's license
//   <curriculum>/<subject>/subject.ts
//   <curriculum>/<subject>/misconceptions.ts       its misconception library
//   <curriculum>/<subject>/patterns.ts             its exercise pattern library
//   <curriculum>/<subject>/grade-<n>/grade.ts      its units, in teaching order
//   <curriculum>/<subject>/grade-<n>/<unit>/unit.ts
//   …/<unit>/skills/<skill>/lesson.md
//   …/<unit>/skills/<skill>/another-way.md         optional: a second explanation
//   …/<unit>/skills/<skill>/templates.ts           its item templates
//   …/<unit>/skills/<skill>/templates.test.ts      their property tests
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
  type ExercisePattern,
  misfits,
  type PatternLibrary,
  patternsFileSchema,
} from "../../domain/exercise-pattern.ts";
import {
  type ItemTemplate,
  itemProblems,
  skillTemplatesProblems,
  templatesFileSchema,
} from "../../domain/item.ts";
import {
  type MisconceptionEntry,
  type MisconceptionLibrary,
  misconceptionsFileSchema,
  reviewSkills,
} from "../../domain/misconception-library.ts";
import {
  dependsOn,
  repeatedSkills,
  type SkillMapProblem,
  skillMapProblems,
  type SkillNode,
} from "../../domain/skill-map.ts";
import { compileAnotherWay, compileLesson } from "./lesson.ts";
import { type ContentFile, contentVersion } from "./version.ts";

export type BuildOptions = {
  /** The content root's folder. */
  root: string;
  /** Whether units that aren't published are built too (all but production). */
  includeDrafts: boolean;
};

/** Something wrong in the content: the file, relative to the root, and where. */
export type ContentProblem = { file: string; line?: number; message: string };

/** A built skill's `templates.ts`, which the template index imports. */
export type TemplateFile = Pick<
  UnitBundle,
  "curriculum" | "subject" | "grade" | "unit"
> & {
  skill: string;
  /** The file's path, as the content root's path was given. */
  path: string;
};

export type BuiltContent = {
  catalog: Catalog;
  bundles: UnitBundle[];
  templateFiles: TemplateFile[];
  /** Each subject's misconception library, for the subjects that have one. */
  misconceptions: MisconceptionLibrary[];
  /** Each subject's exercise pattern library, for the subjects that have one. */
  patterns: PatternLibrary[];
};

/** What a subject's units are checked against, and add to. */
type SubjectContext = {
  /**
   * Its misconception library: empty without `misconceptions.ts`, undefined
   * when the file has a problem (reported), so templates aren't checked
   * against it.
   */
  library: readonly MisconceptionEntry[] | undefined;
  /**
   * Its exercise pattern library: "none" without `patterns.ts`, where
   * templates name no pattern, and undefined when the file has a problem, as
   * above. An empty one is still a library, so every template must name a
   * pattern.
   */
  patterns: readonly ExercisePattern[] | "none" | undefined;
  /** Its units' skills, for the check that each skill ID is used once. */
  units: { name: string; file: string; skills: readonly SkillNode[] }[];
};

export type BuildResult =
  ({ ok: true } & BuiltContent) | { ok: false; problems: ContentProblem[] };

const LICENSE = "LICENSE.md";
const SUBJECT_FILE = "subject.ts";
const MISCONCEPTIONS_FILE = "misconceptions.ts";
const PATTERNS_FILE = "patterns.ts";
const GRADE_FILE = "grade.ts";
const UNIT_FILE = "unit.ts";
const LESSON_FILE = "lesson.md";
const ANOTHER_WAY_FILE = "another-way.md";
const TEMPLATES_FILE = "templates.ts";
const TEMPLATES_TEST_FILE = "templates.test.ts";
const SKILL_FILES = [
  LESSON_FILE,
  ANOTHER_WAY_FILE,
  TEMPLATES_FILE,
  TEMPLATES_TEST_FILE,
];
/**
 * Seeds each template is tried with: a quick check that a broken template
 * can't reach a deployment even if its tests weren't run. The tests try
 * thousands.
 */
const BUILD_SEEDS = 20;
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
  const templateFiles: TemplateFile[] = [];
  const misconceptions: MisconceptionLibrary[] = [];
  const patterns: PatternLibrary[] = [];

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
    const has = (name: string) =>
      entries.some((entry) => entry.isFile() && entry.name === name);
    const file = join(path, SUBJECT_FILE);
    let title: string | undefined;
    if (has(SUBJECT_FILE)) {
      title = (await loadData(file, subjectFileSchema, report))?.title;
    } else {
      report(file, `a subject's folder needs its ${SUBJECT_FILE}`);
    }

    // The library is optional: without it, no template may name a
    // misconception, which the templates' check reports.
    const context: SubjectContext = {
      library: [],
      patterns: "none",
      units: [],
    };
    if (has(MISCONCEPTIONS_FILE)) {
      const library = await loadData(
        join(path, MISCONCEPTIONS_FILE),
        misconceptionsFileSchema,
        report,
      );
      if (library) {
        misconceptions.push({ curriculum, subject, entries: library });
      }
      context.library = library;
    }
    if (has(PATTERNS_FILE)) {
      const patternsFile = join(path, PATTERNS_FILE);
      const library = await loadData(patternsFile, patternsFileSchema, report);
      if (library) {
        patterns.push({ curriculum, subject, entries: library });
        checkPatterns(patternsFile, library, context.library);
      }
      context.patterns = library;
    }

    for (const entry of entries) {
      const entryPath = join(path, entry.name);
      if (
        entry.isFile() &&
        [SUBJECT_FILE, MISCONCEPTIONS_FILE, PATTERNS_FILE].includes(entry.name)
      ) {
        continue;
      }
      const grade = entry.isDirectory()
        ? gradeFromFolder(entry.name)
        : undefined;
      if (grade === undefined) {
        report(
          entryPath,
          `a subject's folder holds its ${SUBJECT_FILE}, its ${MISCONCEPTIONS_FILE}, its ${PATTERNS_FILE} and grade folders named grade-1 to grade-12`,
        );
        continue;
      }
      const place = { curriculum, subject, grade };
      const units = await buildGrade(place, entryPath, context);
      if (title !== undefined) {
        catalog.subjects.push({ ...place, title, units });
      }
    }

    for (const { skill, unit, first } of repeatedSkills(context.units)) {
      const { file } = context.units.find(({ name }) => name === unit) ?? {};
      report(
        file ?? path,
        `the skill "${skill}" is also in ${first}: a skill's ID is unique within its subject`,
      );
    }
  }

  /**
   * Checks that the misconceptions a pattern names are in the subject's
   * library and in use. A retired pattern may keep a retired one, since no
   * template follows it. A pattern's skills aren't checked: they may be
   * written later, and a template's skill must be among them.
   */
  function checkPatterns(
    file: string,
    patterns: readonly ExercisePattern[],
    library: SubjectContext["library"],
  ): void {
    if (!library) return; // It's reported; its uses can't be checked.
    for (const pattern of patterns) {
      for (const id of pattern.misconceptions) {
        const entry = library.find((e) => e.id === id);
        if (!entry) {
          report(
            file,
            `the pattern "${pattern.id}": the misconception "${id}" isn't in the subject's ${MISCONCEPTIONS_FILE}`,
          );
        } else if (entry.retired && !pattern.retired) {
          report(
            file,
            `the pattern "${pattern.id}": the misconception "${id}" is retired in ${MISCONCEPTIONS_FILE}, so no pattern in use may name it`,
          );
        }
      }
    }
  }

  async function buildGrade(
    {
      curriculum,
      subject,
      grade,
    }: Pick<UnitBundle, "curriculum" | "subject" | "grade">,
    path: string,
    context: SubjectContext,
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
      const built = await buildUnit(place, join(path, unit), context);
      if (!built) continue;
      const { bundle } = built;
      if (bundle.published || options.includeDrafts) {
        bundles.push(bundle);
        templateFiles.push(...built.templateFiles);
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
    context: SubjectContext,
  ): Promise<
    { bundle: UnitBundle; templateFiles: TemplateFile[] } | undefined
  > {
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
    context.units.push({
      name: `grade-${place.grade}/${place.unit}`,
      file: unitFile,
      skills: unit.skills,
    });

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
    const templateFiles: TemplateFile[] = [];
    for (const skill of unit.skills) {
      const skillPath = join(path, SKILLS, skill.id);
      for (const entry of await entriesOf(skillPath, { optional: true })) {
        if (!entry.isFile() || !SKILL_FILES.includes(entry.name)) {
          report(
            join(skillPath, entry.name),
            `a skill's folder holds only ${LESSON_FILE}, ${ANOTHER_WAY_FILE} (optional), ${TEMPLATES_FILE} and ${TEMPLATES_TEST_FILE}`,
          );
        }
      }
      const lesson = await buildLesson(
        join(skillPath, LESSON_FILE),
        unit,
        assets,
      );
      const anotherWay = await buildAnotherWay(
        join(skillPath, ANOTHER_WAY_FILE),
        unit,
        assets,
      );
      const templates = await checkTemplates(
        skillPath,
        skill.id,
        unit,
        context,
      );
      if (lesson)
        skills.push({ ...skill, lesson, ...(anotherWay && { anotherWay }) });
      if (templates)
        templateFiles.push({ ...place, skill: skill.id, path: templates });
    }
    if (problems.length > before) return undefined;

    const bundle = {
      ...place,
      title: unit.title,
      published: unit.published,
      contentVersion: contentVersion(await filesOf(path)),
      skills,
    };
    return { bundle, templateFiles };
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

  /** A skill's second explanation, if it has one, checked like its lesson. */
  async function buildAnotherWay(
    path: string,
    unit: UnitData,
    assets: ReadonlyMap<string, Uint8Array>,
  ): Promise<
    NonNullable<UnitBundle["skills"][number]["anotherWay"]> | undefined
  > {
    let markdown: string;
    try {
      markdown = await readFile(path, "utf8");
    } catch (error) {
      // It's optional.
      if (hasCode(error, "ENOENT") || hasCode(error, "ENOTDIR"))
        return undefined;
      throw error;
    }
    const compiled = compileAnotherWay(markdown, (name) => assets.get(name));
    if (!compiled.ok) {
      for (const { line, message } of compiled.problems)
        report(path, message, line);
      return undefined;
    }
    if (unit.published && !compiled.reviewed) {
      report(
        path,
        "the unit is published, so every second explanation must be reviewed (reviewed: true)",
        1,
      );
    }
    return compiled.body;
  }

  /**
   * Checks a skill's item templates, and gives their file's path when it
   * loads. Their code isn't compiled into the output: the template index
   * imports the file itself.
   */
  async function checkTemplates(
    skillPath: string,
    skill: string,
    unit: UnitData,
    { library, patterns }: SubjectContext,
  ): Promise<string | undefined> {
    const entries = await entriesOf(skillPath, { optional: true });
    // A missing skill folder is reported once, for its lesson.
    if (entries.length === 0) return undefined;
    const has = (name: string) =>
      entries.some((entry) => entry.isFile() && entry.name === name);
    const file = join(skillPath, TEMPLATES_FILE);
    if (!has(TEMPLATES_FILE)) {
      report(
        file,
        `each skill needs its ${TEMPLATES_FILE}, with at least one item template`,
      );
      return undefined;
    }
    if (!has(TEMPLATES_TEST_FILE)) {
      report(
        join(skillPath, TEMPLATES_TEST_FILE),
        `each ${TEMPLATES_FILE} needs a ${TEMPLATES_TEST_FILE} beside it, checking every template with testTemplates`,
      );
    }
    const templates = (await loadData(file, templatesFileSchema, report)) as
      ItemTemplate[] | undefined;
    if (!templates) return undefined;

    for (const problem of skillTemplatesProblems(templates)) {
      report(file, problem);
    }
    for (const template of templates) {
      const named = (message: string) =>
        report(file, `the template "${template.id}": ${message}`);
      if (unit.published && !template.reviewed) {
        named(
          "the unit is published, so every template must be reviewed (reviewed: true)",
        );
      }
      // Patterns that didn't load are reported; their uses can't be checked.
      if (patterns) {
        checkPattern(template, skill, unit, patterns).forEach(named);
      }
      for (const { id } of template.misconceptions) {
        // A library that didn't load is reported; its uses can't be checked.
        if (!library) break;
        const entry = library.find((e) => e.id === id);
        if (!entry) {
          named(
            `the misconception "${id}" isn't in the subject's ${MISCONCEPTIONS_FILE}`,
          );
          continue;
        }
        if (entry.retired) {
          named(
            `the misconception "${id}" is retired in ${MISCONCEPTIONS_FILE}, so no template may use it`,
          );
        }
        if (unit.published && !entry.reviewed) {
          named(
            `the unit is published, so the misconception "${id}" must be reviewed in ${MISCONCEPTIONS_FILE} (reviewed: true)`,
          );
        }
        for (const review of reviewSkills(entry, skill)) {
          if (!dependsOn(unit.skills, skill, review)) {
            named(
              `the misconception "${id}" suggests reviewing "${review}", which isn't a prerequisite of "${skill}" in ${UNIT_FILE}`,
            );
          }
        }
      }
      for (let seed = 0; seed < BUILD_SEEDS; seed++) {
        const [problem] = itemProblems(template, seed);
        if (problem !== undefined) {
          named(problem);
          break;
        }
      }
    }
    return file;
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
  return {
    ok: true,
    catalog,
    bundles,
    templateFiles,
    misconceptions,
    patterns,
  };
}

/**
 * Writes the build's output: `catalog.json`, each unit's bundle at
 * `units/<curriculum>/<subject>/grade-<n>/<unit>.json`, and every bundle in
 * `units.json`, the subjects' misconception libraries in
 * `misconceptions.json` and their exercise pattern libraries in
 * `patterns.json`, and `templates.ts`, the index of every built skill's
 * templates. The folder is written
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
    await writeOutput(next, built, out);
    await swapIn(next, out, work);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function writeOutput(
  next: string,
  built: BuiltContent,
  out: string,
): Promise<void> {
  await mkdir(next);
  await writeFile(join(next, "catalog.json"), JSON.stringify(built.catalog));
  // Every unit in one file, which the practice page passes to the phone.
  await writeFile(join(next, "units.json"), JSON.stringify(built.bundles));
  await writeFile(
    join(next, "misconceptions.json"),
    JSON.stringify(built.misconceptions),
  );
  await writeFile(join(next, "patterns.json"), JSON.stringify(built.patterns));
  await writeFile(
    join(next, "templates.ts"),
    templateIndex(built.templateFiles, out),
  );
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

/**
 * The template index: a module that imports every built skill's
 * `templates.ts`, so the app gets their code through `@content/templates`
 * whichever content root was built. Paths are relative to the output folder
 * the module ends up in (`out`), not the one it's written in first.
 */
export function templateIndex(
  files: readonly TemplateFile[],
  out: string,
): string {
  const imports = files.map(({ path }, i) => {
    let from = relative(out, path).split(sep).join("/");
    if (!from.startsWith(".")) from = `./${from}`;
    return `import templates${i} from ${JSON.stringify(from)};\n`;
  });
  const entries = files.map(
    ({ curriculum, subject, grade, unit, skill }, i) => {
      const fields = Object.entries({ curriculum, subject, grade, unit, skill })
        .map(([name, value]) => `${name}: ${JSON.stringify(value)}`)
        .join(", ");
      return `  { ${fields}, templates: templates${i} },\n`;
    },
  );
  return [
    "// Written by `pnpm content:build` (ADR 007): every built skill's item\n",
    "// templates. Don't edit it; it's written again at each build.\n",
    'import type { SkillTemplates } from "@/domain/item";\n',
    ...imports,
    "\nexport const skillTemplates: readonly SkillTemplates[] = [\n",
    ...entries,
    "];\n",
  ].join("");
}

/** What's wrong with the exercise pattern a template names, or doesn't. */
function checkPattern(
  template: ItemTemplate,
  skill: string,
  unit: UnitData,
  patterns: readonly ExercisePattern[] | "none",
): string[] {
  const id = template.pattern;
  if (id === undefined) {
    return patterns === "none"
      ? []
      : [
          `it names no pattern: the subject has a ${PATTERNS_FILE}, so every template follows one of its patterns (pattern: "…")`,
        ];
  }
  const pattern =
    patterns === "none" ? undefined : patterns.find((p) => p.id === id);
  if (!pattern) {
    return [`the pattern "${id}" isn't in the subject's ${PATTERNS_FILE}`];
  }
  const problems = misfits(template, skill, pattern).map(
    (problem) => `it doesn't fit the pattern "${id}": ${problem}`,
  );
  if (pattern.retired) {
    problems.push(
      `the pattern "${id}" is retired in ${PATTERNS_FILE}, so no template may follow it`,
    );
  }
  if (unit.published && !pattern.reviewed) {
    problems.push(
      `the unit is published, so the pattern "${id}" must be reviewed in ${PATTERNS_FILE} (reviewed: true)`,
    );
  }
  return problems;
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
