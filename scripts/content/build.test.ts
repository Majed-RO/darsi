import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { catalogSchema, unitBundleSchema } from "../../domain/content.ts";
import {
  buildContent,
  type BuildResult,
  type ContentProblem,
  templateIndex,
  writeContent,
} from "./build.ts";

const UNIT = "sample/math/grade-7/demo";

const lesson = (reviewed = true) => `---
reviewed: ${reviewed}
objective: هدف
check:
  question: سؤال
  answer: "\`5\`"
---

شرح.
`;

const unitFile = (fields: string) => `export default { ${fields} };\n`;

const SKILLS = `skills: [
  { id: "add", title: "الجمع", kind: "prerequisite" },
  { id: "order", title: "الترتيب", kind: "core", prerequisites: ["add"] },
]`;

/** A sound item template; `fields` replace its own (later keys win). */
const template = (fields = "") => `{
  id: "next", version: 1, level: 1, reviewed: true, kind: "number",
  ranges: { a: [1, 9] },
  generate: (random) => ({ a: random.int(1, 9) }),
  answerOf: ({ a }) => a + 1,
  question: "ما العدد الذي يلي \`{a}\`؟",
  misconceptions: [],
  hints: ["عُدّ إلى الأمام.", "أضف واحدًا."],
  solution: ["\`{a} + 1 = {answer}\`"],
  ${fields}
}`;

const templatesFile = (...templates: string[]) =>
  `export default [${templates.join(", ")}];\n`;

/** A template's field naming the library entry "same". */
const NAMES_SAME = `misconceptions: [{ id: "same", answerOf: ({ a }) => a, message: "أضف واحدًا." }]`;

const LIBRARY = "sample/math/misconceptions.ts";

/** A sound misconception library entry; `fields` replace its own. */
const entry = (fields = "") => `{
  id: "same", title: "يكرر العدد", belief: "يظن أن العدد يلي نفسه.",
  reviewed: true, source: "teaching",
  ${fields}
}`;

const libraryFile = (...entries: string[]) =>
  `export default [${entries.join(", ")}];\n`;

const PATTERNS = "sample/math/patterns.ts";

/** A sound exercise pattern; `fields` replace its own. */
const pattern = (fields = "") => `{
  id: "after", skills: ["add", "order"], archetype: "يُعطى عدد، ويُطلب ما يليه.",
  purpose: "direct", levels: [1], answer: { darsi: ["number"] },
  variation: { varies: "العدد.", stays: "السؤال عن العدد التالي." },
  source: "own", reviewed: true,
  ${fields}
}`;

/** A template's field naming the pattern "after". */
const FOLLOWS = 'pattern: "after",';

/** A skill's templates and their test file, which the build only requires. */
const templatesOf = (skill: string, file = templatesFile(template())) => ({
  [`${UNIT}/skills/${skill}/templates.ts`]: file,
  [`${UNIT}/skills/${skill}/templates.test.ts`]: "// The template tests.\n",
});

/** A sound content root: one subject, one grade, one published unit. */
const SOUND: Record<string, string> = {
  "LICENSE.md": "All rights reserved.",
  "sample/math/subject.ts": unitFile('title: "الرياضيات"'),
  "sample/math/grade-7/grade.ts": unitFile('units: ["demo"]'),
  [`${UNIT}/unit.ts`]: unitFile(`title: "وحدة", published: true, ${SKILLS}`),
  [`${UNIT}/skills/add/lesson.md`]: lesson(),
  ...templatesOf("add"),
  [`${UNIT}/skills/order/lesson.md`]: `${lesson()}\n![خط](line.svg)\n`,
  ...templatesOf("order"),
  [`${UNIT}/assets/line.svg`]: "<svg/>",
};

const roots: string[] = [];
afterAll(async () => {
  await Promise.all(roots.map((root) => rm(root, { recursive: true })));
});

/** Writes a content root to a new temporary folder. */
async function contentRoot(files: Record<string, string | undefined>) {
  const root = await mkdtemp(join(tmpdir(), "darsi-content-"));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    if (text === undefined) continue;
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

async function build(
  files: Record<string, string | undefined>,
  includeDrafts = true,
): Promise<BuildResult> {
  return buildContent({ root: await contentRoot(files), includeDrafts });
}

async function problemsOf(
  files: Record<string, string | undefined>,
): Promise<ContentProblem[]> {
  const result = await build(files);
  return result.ok ? [] : result.problems;
}

describe("buildContent", () => {
  it("builds the catalog and each unit's bundle", async () => {
    const result = await build(SOUND);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));

    expect(catalogSchema.parse(result.catalog)).toEqual({
      subjects: [
        {
          curriculum: "sample",
          subject: "math",
          grade: 7,
          title: "الرياضيات",
          units: [{ unit: "demo", title: "وحدة", published: true }],
        },
      ],
    });
    const [bundle] = result.bundles;
    expect(unitBundleSchema.parse(bundle)).toMatchObject({
      curriculum: "sample",
      subject: "math",
      grade: 7,
      unit: "demo",
      title: "وحدة",
      published: true,
      skills: [
        { id: "add", kind: "prerequisite", prerequisites: [] },
        { id: "order", kind: "core", prerequisites: ["add"] },
      ],
    });
    expect(bundle?.skills[1]?.lesson.body).toContainEqual(
      expect.objectContaining({ type: "image", alt: "خط" }),
    );
  });

  it("gives the bundle the skills its diagnostic tests first, or none", async () => {
    const listOf = async (files: Record<string, string>) => {
      const result = await build(files);
      return result.ok ? result.bundles[0]?.diagnostic : result.problems;
    };
    expect(await listOf(SOUND)).toEqual([]);
    expect(
      await listOf({
        ...SOUND,
        [`${UNIT}/unit.ts`]: unitFile(
          `title: "وحدة", published: true, ${SKILLS}, diagnostic: ["order"]`,
        ),
      }),
    ).toEqual(["order"]);
  });

  it("gives the same content version twice, and a new one after a change", async () => {
    const versionOf = async (files: Record<string, string>) => {
      const result = await build(files);
      return result.ok ? result.bundles[0]?.contentVersion : undefined;
    };
    const version = await versionOf(SOUND);
    expect(version).toMatch(/^[0-9a-f]{16}$/);
    expect(await versionOf(SOUND)).toBe(version);
    expect(
      await versionOf({ ...SOUND, [`${UNIT}/assets/line.svg`]: "<svg />" }),
    ).not.toBe(version);
  });

  it("skips names starting with . or _, and files at the root", async () => {
    const result = await build({
      ...SOUND,
      "README.md": "Content.",
      ".github/workflows/content.yml": "on: push",
      "_prompts/hints.md": "Write hints.",
      [`${UNIT}/.DS_Store`]: "",
    });
    expect(result.ok).toBe(true);
  });

  it("leaves drafts out when asked, keeping their subject and grade", async () => {
    const draft = {
      ...SOUND,
      [`${UNIT}/unit.ts`]: unitFile(
        `title: "وحدة", published: false, ${SKILLS}`,
      ),
    };
    const withDrafts = await build(draft, true);
    expect(withDrafts.ok && withDrafts.bundles).toHaveLength(1);
    expect(withDrafts.ok && withDrafts.catalog.subjects[0]?.units).toEqual([
      { unit: "demo", title: "وحدة", published: false },
    ]);

    const withoutDrafts = await build(draft, false);
    expect(withoutDrafts.ok && withoutDrafts.bundles).toEqual([]);
    expect(withoutDrafts.ok && withoutDrafts.catalog.subjects).toEqual([
      expect.objectContaining({ subject: "math", grade: 7, units: [] }),
    ]);
    expect(withoutDrafts.ok && withoutDrafts.templateFiles).toEqual([]);
  });

  it("lists each built skill's templates.ts", async () => {
    const root = await contentRoot(SOUND);
    const result = await buildContent({ root, includeDrafts: true });
    if (!result.ok) throw new Error(JSON.stringify(result.problems));

    const place = { curriculum: "sample", subject: "math", grade: 7 };
    expect(result.templateFiles).toEqual([
      {
        ...place,
        unit: "demo",
        skill: "add",
        path: join(root, UNIT, "skills/add/templates.ts"),
      },
      {
        ...place,
        unit: "demo",
        skill: "order",
        path: join(root, UNIT, "skills/order/templates.ts"),
      },
    ]);
  });

  it("lists a subject and grade that has no units yet", async () => {
    const result = await build({
      "LICENSE.md": "",
      "sample/math/subject.ts": unitFile('title: "الرياضيات"'),
      "sample/math/grade-7/.gitkeep": "",
    });
    expect(result.ok && result.catalog.subjects).toEqual([
      expect.objectContaining({ subject: "math", grade: 7, units: [] }),
    ]);
  });

  it("orders a grade's units as its grade.ts lists them, not by folder name", async () => {
    const result = await build({
      ...SOUND,
      "sample/math/grade-7/grade.ts": unitFile('units: ["demo", "basics"]'),
      "sample/math/grade-7/basics/unit.ts": unitFile(
        `title: "أساسيات", published: true, skills: [
          { id: "count", title: "العدّ", kind: "core" },
        ]`,
      ),
      "sample/math/grade-7/basics/skills/count/lesson.md": lesson(),
      "sample/math/grade-7/basics/skills/count/templates.ts":
        templatesFile(template()),
      "sample/math/grade-7/basics/skills/count/templates.test.ts": "",
    });
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.catalog.subjects[0]?.units.map(({ unit }) => unit)).toEqual([
      "demo",
      "basics",
    ]);
    expect(result.bundles.map(({ unit }) => unit)).toEqual(["demo", "basics"]);
  });

  it("refuses an unreviewed lesson in a published unit, but not in a draft", async () => {
    const unreviewed = {
      ...SOUND,
      [`${UNIT}/skills/add/lesson.md`]: lesson(false),
    };
    expect(await problemsOf(unreviewed)).toEqual([
      {
        file: `${UNIT}/skills/add/lesson.md`,
        line: 1,
        message:
          "the unit is published, so every lesson must be reviewed (reviewed: true)",
      },
    ]);
    expect(
      await problemsOf({
        ...unreviewed,
        [`${UNIT}/unit.ts`]: unitFile(
          `title: "وحدة", published: false, ${SKILLS}`,
        ),
      }),
    ).toEqual([]);
  });

  describe("a second explanation", () => {
    const ANOTHER_WAY = `${UNIT}/skills/order/another-way.md`;
    const anotherWay = (reviewed = true) =>
      `---\nreviewed: ${reviewed}\n---\n\nطريقة أخرى.\n\n![خط](line.svg)\n`;

    it("is built into its skill, with the unit's pictures", async () => {
      const result = await build({ ...SOUND, [ANOTHER_WAY]: anotherWay() });
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      const [add, order] = result.bundles[0]?.skills ?? [];
      expect(order?.anotherWay).toEqual([
        {
          type: "paragraph",
          children: [{ type: "text", text: "طريقة أخرى." }],
        },
        expect.objectContaining({ type: "image", alt: "خط" }),
      ]);
      expect(add).not.toHaveProperty("anotherWay");
    });

    it("changes the unit's content version", async () => {
      const versionOf = async (files: Record<string, string>) => {
        const result = await build(files);
        if (!result.ok) throw new Error(JSON.stringify(result.problems));
        return result.bundles[0]?.contentVersion;
      };
      expect(
        await versionOf({ ...SOUND, [ANOTHER_WAY]: anotherWay() }),
      ).not.toBe(await versionOf(SOUND));
    });

    it("is refused unreviewed in a published unit, but not in a draft", async () => {
      const unreviewed = { ...SOUND, [ANOTHER_WAY]: anotherWay(false) };
      expect(await problemsOf(unreviewed)).toEqual([
        {
          file: ANOTHER_WAY,
          line: 1,
          message:
            "the unit is published, so every second explanation must be reviewed (reviewed: true)",
        },
      ]);
      expect(
        await problemsOf({
          ...unreviewed,
          [`${UNIT}/unit.ts`]: unitFile(
            `title: "وحدة", published: false, ${SKILLS}`,
          ),
        }),
      ).toEqual([]);
    });

    it("is checked like a lesson, with the lines of its problems", async () => {
      expect(
        await problemsOf({
          ...SOUND,
          [ANOTHER_WAY]: "---\nreviewed: true\n---\n\nالعدد 5.\n",
        }),
      ).toEqual([
        {
          file: ANOTHER_WAY,
          line: 5,
          message:
            'a digit outside backticks: write every number as math, like `5` (in "العدد 5.")',
        },
      ]);
    });
  });

  it("refuses a file a skill's folder doesn't hold, such as a misspelled one", async () => {
    expect(
      await problemsOf({
        ...SOUND,
        [`${UNIT}/skills/order/another_way.md`]: "---\nreviewed: true\n---\n",
        [`${UNIT}/skills/order/notes.txt`]: "ملاحظات",
      }),
    ).toEqual([
      expect.objectContaining({
        file: `${UNIT}/skills/order/another_way.md`,
        message:
          "a skill's folder holds only lesson.md, another-way.md (optional), templates.ts and templates.test.ts",
      }),
      expect.objectContaining({ file: `${UNIT}/skills/order/notes.txt` }),
    ]);
  });

  it("refuses an unreviewed template in a published unit, but not in a draft", async () => {
    const unreviewed = {
      ...SOUND,
      ...templatesOf("add", templatesFile(template("reviewed: false"))),
    };
    expect(await problemsOf(unreviewed)).toEqual([
      {
        file: `${UNIT}/skills/add/templates.ts`,
        message:
          'the template "next": the unit is published, so every template must be reviewed (reviewed: true)',
      },
    ]);
    expect(
      await problemsOf({
        ...unreviewed,
        [`${UNIT}/unit.ts`]: unitFile(
          `title: "وحدة", published: false, ${SKILLS}`,
        ),
      }),
    ).toEqual([]);
  });

  it("accepts levels with no gap, and a review of a prerequisite", async () => {
    const result = await build({
      ...SOUND,
      [LIBRARY]: libraryFile(entry('review: ["add"]')),
      ...templatesOf(
        "order",
        templatesFile(
          template(),
          template('id: "next-two", level: 2'),
          template(`id: "next-three", ${NAMES_SAME}`),
        ),
      ),
    });
    expect(result.ok ? [] : result.problems).toEqual([]);
  });

  describe("the misconception library", () => {
    it("is given with the build, and needed only when a template names an entry", async () => {
      const result = await build({
        ...SOUND,
        [LIBRARY]: libraryFile(entry(), entry('id: "unused", reviewed: false')),
        ...templatesOf("order", templatesFile(template(NAMES_SAME))),
      });
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(result.misconceptions).toEqual([
        {
          curriculum: "sample",
          subject: "math",
          entries: [
            expect.objectContaining({ id: "same", review: [], retired: false }),
            expect.objectContaining({ id: "unused", reviewed: false }),
          ],
        },
      ]);

      const without = await build(SOUND);
      expect(without.ok && without.misconceptions).toEqual([]);
    });

    it("lets a skill name an entry whose review is that skill itself", async () => {
      expect(
        await problemsOf({
          ...SOUND,
          [LIBRARY]: libraryFile(entry('review: ["add"]')),
          // Reviewing add is suggested from order; from add itself, nothing.
          ...templatesOf("add", templatesFile(template(NAMES_SAME))),
          ...templatesOf("order", templatesFile(template(NAMES_SAME))),
        }),
      ).toEqual([]);
    });

    it("refuses an unreviewed entry in a published unit, but not in a draft", async () => {
      const unreviewed = {
        ...SOUND,
        [LIBRARY]: libraryFile(entry("reviewed: false")),
        ...templatesOf("add", templatesFile(template(NAMES_SAME))),
      };
      expect(await problemsOf(unreviewed)).toEqual([
        {
          file: `${UNIT}/skills/add/templates.ts`,
          message:
            'the template "next": the unit is published, so the misconception "same" must be reviewed in misconceptions.ts (reviewed: true)',
        },
      ]);
      expect(
        await problemsOf({
          ...unreviewed,
          [`${UNIT}/unit.ts`]: unitFile(
            `title: "وحدة", published: false, ${SKILLS}`,
          ),
        }),
      ).toEqual([]);
    });

    it("reports its own problems, without blaming the templates that name it", async () => {
      expect(
        await problemsOf({
          ...SOUND,
          [LIBRARY]: libraryFile(entry(), entry()),
          ...templatesOf("add", templatesFile(template(NAMES_SAME))),
        }),
      ).toEqual([
        {
          file: LIBRARY,
          message: '1.id: the misconception "same" is defined twice',
        },
      ]);
    });
  });

  describe("the exercise pattern library", () => {
    /** A subject with a library, its templates all following "after". */
    const WITH_PATTERNS = {
      ...SOUND,
      [PATTERNS]: libraryFile(pattern()),
      ...templatesOf("add", templatesFile(template(FOLLOWS))),
      ...templatesOf("order", templatesFile(template(FOLLOWS))),
    };
    const inAdd = (message: string) => ({
      file: `${UNIT}/skills/add/templates.ts`,
      message: `the template "next": ${message}`,
    });

    it("is given with the build, and is optional", async () => {
      const result = await build({
        ...WITH_PATTERNS,
        // Neither its skill nor its answer format exists yet.
        [PATTERNS]: libraryFile(
          pattern(),
          pattern(`id: "later", skills: ["not-written"], reviewed: false,
            answer: { book: ["open-answer"], darsi: [] }, source: "book",
            places: [{
              book: { title: "كتاب", grade: 6, edition: "الأولى" },
              lesson: "2-1", pages: [9],
            }],`),
        ),
      });
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(result.patterns).toEqual([
        {
          curriculum: "sample",
          subject: "math",
          entries: [
            expect.objectContaining({ id: "after", retired: false }),
            expect.objectContaining({ id: "later", skills: ["not-written"] }),
          ],
        },
      ]);

      const without = await build(SOUND);
      expect(without.ok && without.patterns).toEqual([]);
    });

    it("accepts a template whose misconceptions are its pattern's", async () => {
      expect(
        await problemsOf({
          ...WITH_PATTERNS,
          [LIBRARY]: libraryFile(entry()),
          [PATTERNS]: libraryFile(pattern('misconceptions: ["same"]')),
          ...templatesOf(
            "add",
            templatesFile(template(`${FOLLOWS} ${NAMES_SAME}`)),
          ),
        }),
      ).toEqual([]);
    });

    it("refuses an unreviewed pattern in a published unit, but not in a draft", async () => {
      const unreviewed = {
        ...WITH_PATTERNS,
        [PATTERNS]: libraryFile(
          pattern(),
          pattern('id: "new", reviewed: false'),
        ),
        ...templatesOf("add", templatesFile(template('pattern: "new"'))),
      };
      expect(await problemsOf(unreviewed)).toEqual([
        inAdd(
          'the unit is published, so the pattern "new" must be reviewed in patterns.ts (reviewed: true)',
        ),
      ]);
      expect(
        await problemsOf({
          ...unreviewed,
          [`${UNIT}/unit.ts`]: unitFile(
            `title: "وحدة", published: false, ${SKILLS}`,
          ),
        }),
      ).toEqual([]);
    });

    it("reports its own problems, without blaming the templates", async () => {
      expect(
        await problemsOf({
          ...WITH_PATTERNS,
          [PATTERNS]: libraryFile(pattern(), pattern()),
        }),
      ).toEqual([
        {
          file: PATTERNS,
          message: '1.id: the pattern "after" is defined twice',
        },
      ]);
    });

    it("isn't blamed for a misconception library that doesn't load", async () => {
      expect(
        await problemsOf({
          ...WITH_PATTERNS,
          [LIBRARY]: libraryFile(entry(), entry()),
          [PATTERNS]: libraryFile(pattern('misconceptions: ["same"]')),
        }),
      ).toEqual([
        {
          file: LIBRARY,
          message: '1.id: the misconception "same" is defined twice',
        },
      ]);
    });

    it("lets only a retired pattern keep a retired misconception", async () => {
      const files = (fields: string) => ({
        ...WITH_PATTERNS,
        [LIBRARY]: libraryFile(entry("retired: true")),
        [PATTERNS]: libraryFile(
          pattern(),
          pattern(`id: "old", misconceptions: ["same"], ${fields}`),
        ),
      });
      expect(await problemsOf(files("retired: true"))).toEqual([]);
      expect(await problemsOf(files(""))).toEqual([
        {
          file: PATTERNS,
          message:
            'the pattern "old": the misconception "same" is retired in misconceptions.ts, so no pattern in use may name it',
        },
      ]);
    });

    it.each<[string, Record<string, string>, ContentProblem[]]>([
      [
        "a template that names no pattern",
        templatesOf("add"),
        [
          inAdd(
            'it names no pattern: the subject has a patterns.ts, so every template follows one of its patterns (pattern: "…")',
          ),
        ],
      ],
      [
        "templates without a pattern, when the library is empty",
        {
          [PATTERNS]: libraryFile(),
          ...templatesOf("add"),
          ...templatesOf("order"),
        },
        [
          expect.objectContaining({
            message: expect.stringMatching(/names no pattern/),
          }),
          expect.objectContaining({
            message: expect.stringMatching(/names no pattern/),
          }),
        ],
      ],
      [
        "a pattern that isn't in the library",
        templatesOf("add", templatesFile(template('pattern: "gone"'))),
        [inAdd("the pattern \"gone\" isn't in the subject's patterns.ts")],
      ],
      [
        "a retired pattern",
        {
          [PATTERNS]: libraryFile(
            pattern(),
            pattern('id: "old", retired: true'),
          ),
          ...templatesOf("add", templatesFile(template('pattern: "old"'))),
        },
        [
          inAdd(
            'the pattern "old" is retired in patterns.ts, so no template may follow it',
          ),
        ],
      ],
      [
        "a template that doesn't fit its pattern, saying each reason",
        {
          [LIBRARY]: libraryFile(entry()),
          [PATTERNS]: libraryFile(
            pattern(),
            pattern(
              'id: "other", skills: ["order"], levels: [2], answer: { darsi: ["choice"] }',
            ),
          ),
          ...templatesOf(
            "add",
            templatesFile(template(`pattern: "other", ${NAMES_SAME}`)),
          ),
        },
        [
          `its skill "add" isn't one of the pattern's (order)`,
          "its level 1 isn't one of the pattern's (2)",
          `its answer kind "number" isn't one Darsi asks the pattern in (choice)`,
          `its misconception "same" isn't one of the pattern's: add it there if the pattern can show it`,
        ].map((problem) =>
          inAdd(`it doesn't fit the pattern "other": ${problem}`),
        ),
      ],
      [
        "a pattern's misconception that isn't in the subject's library",
        { [PATTERNS]: libraryFile(pattern('misconceptions: ["gone"]')) },
        [
          {
            file: PATTERNS,
            message:
              'the pattern "after": the misconception "gone" isn\'t in the subject\'s misconceptions.ts',
          },
        ],
      ],
    ])("refuses %s", async (_, change, problems) => {
      expect(await problemsOf({ ...WITH_PATTERNS, ...change })).toEqual(
        problems,
      );
    });

    it("refuses a template naming a pattern in a subject without one", async () => {
      expect(
        await problemsOf({
          ...SOUND,
          ...templatesOf("add", templatesFile(template(FOLLOWS))),
        }),
      ).toEqual([
        inAdd("the pattern \"after\" isn't in the subject's patterns.ts"),
      ]);
    });
  });

  describe("refuses templates", () => {
    const templatesProblem = (skill: string, message: string | RegExp) => ({
      file: `${UNIT}/skills/${skill}/templates.ts`,
      message:
        typeof message === "string" ? message : expect.stringMatching(message),
    });

    it.each<[string, Record<string, string | undefined>, ContentProblem]>([
      [
        "a skill without them",
        { [`${UNIT}/skills/add/templates.ts`]: undefined },
        templatesProblem(
          "add",
          "each skill needs its templates.ts, with at least one item template",
        ),
      ],
      [
        "a templates.ts without its tests",
        { [`${UNIT}/skills/add/templates.test.ts`]: undefined },
        {
          file: `${UNIT}/skills/add/templates.test.ts`,
          message:
            "each templates.ts needs a templates.test.ts beside it, checking every template with testTemplates",
        },
      ],
      [
        "an empty list",
        templatesOf("add", templatesFile()),
        templatesProblem("add", "a skill needs at least one template"),
      ],
      [
        "a field the schema refuses, with where it is",
        templatesOf("add", templatesFile(template("level: 4"))),
        templatesProblem("add", /^0\.level: /),
      ],
      [
        "levels with a gap",
        templatesOf(
          "add",
          templatesFile(template(), template('id: "hard", level: 3')),
        ),
        templatesProblem("add", /skip 2/),
      ],
      [
        "an ID used twice",
        templatesOf("add", templatesFile(template(), template())),
        templatesProblem("add", 'the template "next" is defined twice'),
      ],
      [
        "a misconception the subject has no library for",
        templatesOf("add", templatesFile(template(NAMES_SAME))),
        templatesProblem(
          "add",
          'the template "next": the misconception "same" isn\'t in the subject\'s misconceptions.ts',
        ),
      ],
      [
        "a misconception that isn't in the library",
        {
          [LIBRARY]: libraryFile(entry('id: "other"')),
          ...templatesOf("add", templatesFile(template(NAMES_SAME))),
        },
        templatesProblem(
          "add",
          'the template "next": the misconception "same" isn\'t in the subject\'s misconceptions.ts',
        ),
      ],
      [
        "a retired misconception",
        {
          [LIBRARY]: libraryFile(entry("retired: true")),
          ...templatesOf("add", templatesFile(template(NAMES_SAME))),
        },
        templatesProblem(
          "add",
          'the template "next": the misconception "same" is retired in misconceptions.ts, so no template may use it',
        ),
      ],
      [
        "a review of a skill that isn't a prerequisite",
        {
          [LIBRARY]: libraryFile(entry('review: ["order"]')),
          ...templatesOf("add", templatesFile(template(NAMES_SAME))),
        },
        templatesProblem(
          "add",
          'the template "next": the misconception "same" suggests reviewing "order", which isn\'t a prerequisite of "add" in unit.ts',
        ),
      ],
      [
        "a template that fails on a seed",
        templatesOf("add", templatesFile(template("answerOf: () => 1.5"))),
        templatesProblem(
          "add",
          'the template "next": seed 0: the answer is 1.5, not a number answer',
        ),
      ],
    ])("%s", async (_, change, problem) => {
      expect(await problemsOf({ ...SOUND, ...change })).toContainEqual(problem);
    });
  });

  describe("refuses", () => {
    it.each<[string, Record<string, string | undefined>, ContentProblem]>([
      [
        "a content root without its license",
        { "LICENSE.md": undefined },
        {
          file: "LICENSE.md",
          message: "the content root needs its license file",
        },
      ],
      [
        "a folder that isn't named like an ID",
        { "Sample/math/subject.ts": "" },
        {
          file: "Sample",
          message: expect.stringMatching(
            /^a curriculum's folder must be named in lower case/,
          ),
        },
      ],
      [
        "a file where a subject's folder should be",
        { "sample/notes.md": "" },
        {
          file: "sample/notes.md",
          message: "a curriculum's folder holds only subject folders",
        },
      ],
      [
        "a subject without its subject.ts",
        { "sample/math/subject.ts": undefined },
        {
          file: "sample/math/subject.ts",
          message: "a subject's folder needs its subject.ts",
        },
      ],
      [
        "a grade folder out of range",
        { "sample/math/grade-13/x/unit.ts": "" },
        {
          file: "sample/math/grade-13",
          message:
            "a subject's folder holds its subject.ts, its misconceptions.ts, its patterns.ts and grade folders named grade-1 to grade-12",
        },
      ],
      [
        "a skill ID that another unit of the subject uses",
        {
          "sample/math/grade-6/grade.ts": unitFile('units: ["basics"]'),
          "sample/math/grade-6/basics/unit.ts": unitFile(
            `title: "أساسيات", published: true, skills: [
              { id: "add", title: "الجمع", kind: "core" },
            ]`,
          ),
          "sample/math/grade-6/basics/skills/add/lesson.md": lesson(),
          "sample/math/grade-6/basics/skills/add/templates.ts":
            templatesFile(template()),
          "sample/math/grade-6/basics/skills/add/templates.test.ts": "",
        },
        {
          file: `${UNIT}/unit.ts`,
          message:
            'the skill "add" is also in grade-6/basics: a skill\'s ID is unique within its subject',
        },
      ],
      [
        "a grade with units but no grade.ts",
        { "sample/math/grade-7/grade.ts": undefined },
        {
          file: "sample/math/grade-7/grade.ts",
          message:
            "a grade's folder with units needs its grade.ts, listing them in teaching order",
        },
      ],
      [
        "a unit folder that grade.ts doesn't list",
        { "sample/math/grade-7/grade.ts": unitFile("units: []") },
        {
          file: UNIT,
          message: "this unit's folder isn't listed in grade.ts",
        },
      ],
      [
        "a unit that grade.ts lists without its folder",
        { "sample/math/grade-7/grade.ts": unitFile('units: ["demo", "gone"]') },
        {
          file: "sample/math/grade-7/grade.ts",
          message: 'the unit "gone" is listed but has no folder',
        },
      ],
      [
        "a unit that grade.ts lists twice",
        { "sample/math/grade-7/grade.ts": unitFile('units: ["demo", "demo"]') },
        {
          file: "sample/math/grade-7/grade.ts",
          message: 'the unit "demo" is listed twice',
        },
      ],
      [
        "a file in a grade's folder",
        { "sample/math/grade-7/notes.md": "" },
        {
          file: "sample/math/grade-7/notes.md",
          message: "a grade's folder holds only its grade.ts and unit folders",
        },
      ],
      [
        "an unknown file in a unit",
        { [`${UNIT}/notes.md`]: "" },
        {
          file: `${UNIT}/notes.md`,
          message: "a unit's folder holds only unit.ts, skills/ and assets/",
        },
      ],
      [
        "a skill folder that unit.ts doesn't list",
        { [`${UNIT}/skills/extra/lesson.md`]: lesson() },
        {
          file: `${UNIT}/skills/extra`,
          message: "this skill's folder isn't listed in unit.ts",
        },
      ],
      [
        "a listed skill without its lesson",
        { [`${UNIT}/skills/add/lesson.md`]: undefined },
        {
          file: `${UNIT}/skills/add/lesson.md`,
          message:
            "each skill listed in unit.ts needs a folder with its lesson.md",
        },
      ],
      [
        "an asset that isn't a named SVG",
        { [`${UNIT}/assets/photo.png`]: "" },
        {
          file: `${UNIT}/assets/photo.png`,
          message:
            'assets/ holds only SVG pictures, named like "number-line.svg"',
        },
      ],
      [
        "a problem in a lesson, with its line",
        { [`${UNIT}/skills/add/lesson.md`]: `${lesson()}\n# عنوان\n` },
        {
          file: `${UNIT}/skills/add/lesson.md`,
          line: 11,
          message: 'only "##" headings are allowed',
        },
      ],
      [
        "a misspelt field in unit.ts",
        {
          [`${UNIT}/unit.ts`]: unitFile(
            `title: "وحدة", publised: true, ${SKILLS}`,
          ),
        },
        {
          file: `${UNIT}/unit.ts`,
          message: expect.stringMatching(/publised|published/),
        },
      ],
      [
        "skills that depend on each other in a circle",
        {
          [`${UNIT}/unit.ts`]:
            unitFile(`title: "وحدة", published: true, skills: [
            { id: "add", title: "الجمع", kind: "core", prerequisites: ["order"] },
            { id: "order", title: "الترتيب", kind: "core", prerequisites: ["add"] },
          ]`),
        },
        {
          file: `${UNIT}/unit.ts`,
          message:
            "these skills depend on each other in a circle: add → order → add",
        },
      ],
      [
        "a diagnostic listing a skill the unit doesn't have",
        {
          [`${UNIT}/unit.ts`]: unitFile(
            `title: "وحدة", published: true, ${SKILLS}, diagnostic: ["other"]`,
          ),
        },
        {
          file: `${UNIT}/unit.ts`,
          message: `the diagnostic lists "other", which isn't in this unit`,
        },
      ],
      [
        "a unit.ts without a default export",
        { [`${UNIT}/unit.ts`]: "export const unit = {};\n" },
        {
          file: `${UNIT}/unit.ts`,
          message: "needs a default export: export default { … } satisfies …",
        },
      ],
    ])("%s", async (_, change, problem) => {
      expect(await problemsOf({ ...SOUND, ...change })).toContainEqual(problem);
    });

    it("a unit.ts that can't be loaded", async () => {
      const problems = await problemsOf({
        ...SOUND,
        [`${UNIT}/unit.ts`]: "export default {",
      });
      expect(problems).toEqual([
        {
          file: `${UNIT}/unit.ts`,
          message: expect.stringMatching(/^can't be loaded: /),
        },
      ]);
    });
  });

  it("builds a unit without assets/, and reports one without skills/", async () => {
    const withoutAssets = await build({
      ...SOUND,
      [`${UNIT}/skills/order/lesson.md`]: lesson(),
      [`${UNIT}/assets/line.svg`]: undefined,
    });
    expect(withoutAssets.ok).toBe(true);

    const withoutSkills = await problemsOf({
      ...SOUND,
      [`${UNIT}/skills/add/lesson.md`]: undefined,
      [`${UNIT}/skills/order/lesson.md`]: undefined,
    });
    expect(withoutSkills.map(({ file }) => file)).toEqual([
      `${UNIT}/skills/add/lesson.md`,
      `${UNIT}/skills/order/lesson.md`,
    ]);
  });

  // A folder found while listing its parent can vanish before it's read, if
  // the content changes during the build; the same error as a missing root.
  it("stops at a required folder that's missing, instead of leaving it out", async () => {
    const root = join(await contentRoot({}), "gone");
    await expect(
      buildContent({ root, includeDrafts: true }),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  // The root user can read any folder, so the test needs another user.
  it.skipIf(process.getuid?.() === 0)(
    "stops at a folder it can't read, instead of leaving it out",
    async () => {
      const root = await contentRoot(SOUND);
      const subject = join(root, "sample", "math");
      await chmod(subject, 0o000);
      try {
        await expect(
          buildContent({ root, includeDrafts: true }),
        ).rejects.toMatchObject({ code: "EACCES" });
      } finally {
        await chmod(subject, 0o755);
      }
    },
  );
});

describe("writeContent", () => {
  it("writes the catalog, each bundle and all of them together, replacing what was there", async () => {
    const result = await build(SOUND);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const out = join(await contentRoot({}), ".content");
    await mkdir(join(out, "units", "old"), { recursive: true });
    await writeFile(join(out, "units", "old", "stale.json"), "{}");

    await writeContent(out, result);

    const read = async (path: string) =>
      JSON.parse(await readFile(join(out, path), "utf8")) as unknown;
    expect(await read("catalog.json")).toEqual(result.catalog);
    expect(await read("units/sample/math/grade-7/demo.json")).toEqual(
      result.bundles[0],
    );
    expect(await read("units.json")).toEqual(result.bundles);
    expect(await read("misconceptions.json")).toEqual(result.misconceptions);
    expect(await read("patterns.json")).toEqual(result.patterns);
    expect(await readFile(join(out, "templates.ts"), "utf8")).toBe(
      templateIndex(result.templateFiles, out),
    );
    await expect(
      readFile(join(out, "units", "old", "stale.json")),
    ).rejects.toThrow();
    // Only the output is left beside it, no folder it was written in.
    expect(await readdir(dirname(out))).toEqual([".content"]);
  });

  it("lets several builds write the same output at once", async () => {
    const result = await build(SOUND);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const out = join(await contentRoot({}), ".content");

    await Promise.all(
      Array.from({ length: 5 }, () => writeContent(out, result)),
    );

    expect(
      JSON.parse(await readFile(join(out, "catalog.json"), "utf8")),
    ).toEqual(result.catalog);
    expect(await readdir(dirname(out))).toEqual([".content"]);
  });
});

describe("templateIndex", () => {
  it("imports each templates.ts relative to the output folder", () => {
    const place = { curriculum: "sample", subject: "math", grade: 7 };
    const index = templateIndex(
      [
        {
          ...place,
          unit: "demo",
          skill: "add",
          path: join("/repo", "content", UNIT, "skills/add/templates.ts"),
        },
      ],
      join("/repo", ".content"),
    );

    expect(index).toContain(
      `import templates0 from "../content/${UNIT}/skills/add/templates.ts";`,
    );
    expect(index).toContain(
      '{ curriculum: "sample", subject: "math", grade: 7, unit: "demo", skill: "add", templates: templates0 },',
    );
  });

  it("exports an empty list when no skill was built", () => {
    expect(templateIndex([], "/repo/.content")).toContain(
      "export const skillTemplates: readonly SkillTemplates[] = [\n];",
    );
  });
});
