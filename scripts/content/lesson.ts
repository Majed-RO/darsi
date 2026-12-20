// Compiles a skill's lesson.md into the small tree the app draws (ADR 007),
// and its optional another-way.md, a second explanation written the same way.
//
// A lesson starts with its front matter (between "---" lines), then the
// explanation and worked examples in a small part of Markdown: paragraphs,
// "##" headings, lists, **bold**, pictures from the unit's assets folder, and
// math in backticks (`4 + -7 = -3`). Anything else is refused, and so is a
// digit outside backticks, so every number on screen goes through the app's
// number display.

import type { Image, List, PhrasingContent, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfmTable } from "micromark-extension-gfm-table";
import { parse as parseYaml, YAMLParseError } from "yaml";
import type { z } from "zod";

import {
  anotherWayFrontMatterSchema,
  type Block,
  bodySchema,
  type Inline,
  type Lesson,
  lessonFrontMatterSchema,
  lessonSchema,
  type Line,
} from "../../domain/content.ts";
import { type MathError, parseMath } from "../../domain/math-expression.ts";

/** Something wrong in a lesson, with the line of lesson.md it's on. */
export type LessonProblem = { line: number; message: string };

export type CompiledLesson =
  | { ok: true; reviewed: boolean; lesson: Lesson }
  | { ok: false; problems: LessonProblem[] };

/**
 * Reads a picture from the unit's assets folder by its file name, or gives
 * `undefined` if there's no such file.
 */
export type ReadAsset = (name: string) => Uint8Array | undefined;

/** A picture's file name: a lower-case name ending in ".svg". */
const ASSET_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.svg$/;

/** A decimal digit of any script: Western, Arabic-Indic, Persian, fullwidth… */
const DIGIT = /\p{Nd}/u;

const NOT_ALLOWED: Partial<Record<string, string>> = {
  blockquote: "quotes",
  break: "line breaks inside a paragraph (start a new paragraph)",
  code: "code blocks",
  definition: "link definitions",
  emphasis: "italic text (use **bold**)",
  html: "HTML",
  imageReference: "pictures by reference",
  link: "links",
  linkReference: "links",
  table: "tables",
  thematicBreak: "horizontal lines",
  yaml: "front matter after the start",
};

const MATH_ERRORS: Record<MathError, string> = {
  empty: "the backticks are empty",
  "unexpected-character":
    "use only Western digits 0-9, the signs + - × ÷ = < >, brackets, absolute value bars | | and spaces",
  "unclear-minus":
    'a "-" must be attached to its number for a negative (-5), or have a space on each side for subtraction (6 - 5)',
  "negative-zero": 'write "0", not "-0"',
  "number-too-large": "the number is too large",
  "missing-number": "a number is missing",
  "missing-operator":
    'two numbers with no sign between them (for subtraction, put a space on each side of "-")',
  "unbalanced-brackets": "the brackets don't pair up",
  "unbalanced-bars":
    'the absolute value bars don\'t pair up: each "|" needs another one to close it, inside the same brackets',
  "nested-bars":
    "absolute value bars can't go inside other bars, since which bar closes which would be unclear",
};

/**
 * A skill's second explanation (`another-way.md`), written like a lesson but
 * with only `reviewed` in its front matter.
 */
export type CompiledAnotherWay =
  | { ok: true; reviewed: boolean; body: Block[] }
  | { ok: false; problems: LessonProblem[] };

type Report = (line: number, message: string) => void;

export function compileLesson(
  markdown: string,
  readAsset: ReadAsset,
): CompiledLesson {
  const { problems, report } = problemList();
  const document = readDocument(
    markdown,
    readAsset,
    { name: "lesson", frontMatterSchema: lessonFrontMatterSchema },
    report,
  );
  if (!document) return { ok: false, problems };
  const { frontMatter, frontMatterLine, body } = document;

  const inFrontMatter = (field: string, text: string) =>
    compileText(text, (_, message) =>
      report(frontMatterLine, `${field}: ${message}`),
    );
  const lesson = {
    objective: inFrontMatter("objective", frontMatter.objective),
    body,
    check: {
      question: inFrontMatter("check.question", frontMatter.check.question),
      answer: inFrontMatter("check.answer", frontMatter.check.answer),
    },
  };
  if (problems.length > 0) return { ok: false, problems };

  // The tree is built to fit; this catches a mistake in the compiler itself.
  const checked = lessonSchema.safeParse(lesson);
  if (!checked.success) {
    return {
      ok: false,
      problems: zodProblems(checked.error, frontMatterLine, "compiled lesson"),
    };
  }
  return { ok: true, reviewed: frontMatter.reviewed, lesson: checked.data };
}

/** Compiles a skill's `another-way.md`, by the lesson's rules. */
export function compileAnotherWay(
  markdown: string,
  readAsset: ReadAsset,
): CompiledAnotherWay {
  const { problems, report } = problemList();
  const document = readDocument(
    markdown,
    readAsset,
    {
      name: "second explanation",
      frontMatterSchema: anotherWayFrontMatterSchema,
    },
    report,
  );
  if (!document || problems.length > 0) return { ok: false, problems };

  // The tree is built to fit; this catches a mistake in the compiler itself.
  const checked = bodySchema.safeParse(document.body);
  if (!checked.success) {
    return {
      ok: false,
      problems: zodProblems(
        checked.error,
        document.frontMatterLine,
        "compiled explanation",
      ),
    };
  }
  return {
    ok: true,
    reviewed: document.frontMatter.reviewed,
    body: checked.data,
  };
}

/** Problems reported once each, in the order they're found. */
function problemList(): { problems: LessonProblem[]; report: Report } {
  const problems: LessonProblem[] = [];
  const reported = new Set<string>();
  // An HTML tag pair is two nodes; each problem is reported once per line.
  const report = (line: number, message: string) => {
    const key = `${line}:${message}`;
    if (reported.has(key)) return;
    reported.add(key);
    problems.push({ line, message });
  };
  return { problems, report };
}

/**
 * A Markdown file's front matter, read with its schema, and the rest of it
 * compiled. Its problems are reported; undefined when its front matter is
 * missing or wrong.
 */
function readDocument<S extends z.ZodType>(
  markdown: string,
  readAsset: ReadAsset,
  kind: {
    /** What the file is called in messages, such as "lesson". */
    name: string;
    frontMatterSchema: S;
  },
  report: Report,
):
  | { frontMatter: z.output<S>; frontMatterLine: number; body: Block[] }
  | undefined {
  const root = fromMarkdown(markdown, {
    extensions: [frontmatter(["yaml"]), gfmTable()],
    mdastExtensions: [
      frontmatterFromMarkdown(["yaml"]),
      gfmTableFromMarkdown(),
    ],
  });
  const [first, ...rest] = root.children;

  // The front matter.
  if (first?.type !== "yaml") {
    report(
      1,
      `a ${kind.name} starts with its front matter between "---" lines`,
    );
    return undefined;
  }
  const frontMatterLine = lineOf(first);
  const frontMatter = readFrontMatter(
    first.value,
    frontMatterLine,
    kind.frontMatterSchema,
    report,
  );

  // The explanation and worked examples.
  const body = rest.flatMap((node) => compileBlock(node, readAsset, report));
  if (rest.length === 0) {
    report(
      frontMatterLine,
      `the ${kind.name} has nothing after its front matter`,
    );
  }

  if (frontMatter === undefined) return undefined;
  return { frontMatter, frontMatterLine, body };
}

function readFrontMatter<S extends z.ZodType>(
  source: string,
  line: number,
  schema: S,
  report: Report,
): z.output<S> | undefined {
  let value: unknown;
  try {
    value = parseYaml(source);
  } catch (error) {
    if (error instanceof YAMLParseError && error.code === "BAD_SCALAR_START") {
      // YAML reserves "`" at the start of a value, and a lesson's answer is
      // often only math.
      const at = line + (error.linePos?.[0].line ?? 0);
      report(
        at,
        'a text that starts with ` must be in double quotes, like answer: "`20`"',
      );
    } else {
      report(line, `the front matter isn't valid YAML: ${String(error)}`);
    }
    return undefined;
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    for (const problem of zodProblems(parsed.error, line, "front matter")) {
      report(problem.line, problem.message);
    }
    return undefined;
  }
  return parsed.data;
}

function zodProblems(
  error: z.ZodError,
  line: number,
  where: string,
): LessonProblem[] {
  return error.issues.map((issue) => ({
    line,
    message: `${where}${issue.path.length > 0 ? ` ${issue.path.join(".")}` : ""}: ${issue.message}`,
  }));
}

function compileBlock(
  node: RootContent,
  readAsset: ReadAsset,
  report: (line: number, message: string) => void,
): Block[] {
  const line = lineOf(node);
  switch (node.type) {
    case "paragraph": {
      const [only] = node.children;
      if (node.children.length === 1 && only?.type === "image") {
        const image = compileImage(only, readAsset, report);
        return image ? [image] : [];
      }
      return [{ type: "paragraph", children: compileLine(node, report) }];
    }
    case "heading":
      if (node.depth !== 2) {
        report(line, 'only "##" headings are allowed');
        return [];
      }
      return [{ type: "heading", children: compileLine(node, report) }];
    case "list":
      return compileList(node, report);
    default:
      report(
        line,
        `${NOT_ALLOWED[node.type] ?? node.type} can't be used in lessons`,
      );
      return [];
  }
}

function compileList(
  list: List,
  report: (line: number, message: string) => void,
): Block[] {
  // The app numbers a list from 1, so another start would be lost.
  if (list.ordered === true && (list.start ?? 1) !== 1) {
    report(lineOf(list), "a numbered list must start at 1");
    return [];
  }
  const items: Line[] = [];
  for (const item of list.children) {
    const [paragraph, ...more] = item.children;
    if (paragraph?.type !== "paragraph" || more.length > 0) {
      report(
        lineOf(item),
        "each list item must be one line of text, with no list inside",
      );
    } else {
      items.push(compileLine(paragraph, report));
    }
  }
  return items.length > 0
    ? [{ type: "list", ordered: list.ordered === true, items }]
    : [];
}

function compileImage(
  image: Image,
  readAsset: ReadAsset,
  report: (line: number, message: string) => void,
): Block | undefined {
  const line = lineOf(image);
  if (!ASSET_NAME.test(image.url)) {
    report(
      line,
      `a picture must be an SVG file of the unit's assets folder, named like "number-line.svg" (found "${image.url}")`,
    );
    return undefined;
  }
  const bytes = readAsset(image.url);
  if (!bytes) {
    report(line, `the unit's assets folder has no "${image.url}"`);
    return undefined;
  }
  const alt = image.alt?.trim() ?? "";
  if (alt.length === 0) {
    report(line, "a picture needs a description: ![what it shows](file.svg)");
    return undefined;
  }
  const base64 = Buffer.from(bytes).toString("base64");
  return { type: "image", src: `data:image/svg+xml;base64,${base64}`, alt };
}

/** A paragraph or heading's content, as one line of the tree. */
function compileLine(
  node: { children: PhrasingContent[] },
  report: (line: number, message: string) => void,
): Line {
  const line: Line = [];
  for (const child of node.children) {
    if (child.type === "strong") {
      const children = child.children.flatMap((inner) => {
        if (inner.type === "strong") {
          report(lineOf(inner), "bold inside bold can't be used");
          return [];
        }
        return compilePlain(inner, report);
      });
      if (children.length > 0) line.push({ type: "strong", children });
    } else {
      line.push(...compilePlain(child, report));
    }
  }
  return line;
}

type PlainInline = Exclude<Inline, { type: "strong" }>;

/** Text or math; anything else is reported. */
function compilePlain(
  node: PhrasingContent,
  report: (line: number, message: string) => void,
): PlainInline[] {
  const line = lineOf(node);
  switch (node.type) {
    case "text": {
      // A paragraph's line breaks in the file are spaces on screen.
      const text = node.value.replace(/\s*\n\s*/g, " ");
      if (DIGIT.test(text)) {
        report(
          line,
          `a digit outside backticks: write every number as math, like \`5\` (in "${text.trim()}")`,
        );
        return [];
      }
      return text.length > 0 ? [{ type: "text", text }] : [];
    }
    case "inlineCode": {
      const parsed = parseMath(node.value);
      if (!parsed.ok) {
        report(
          line,
          `math \`${node.value}\`: ${MATH_ERRORS[parsed.error]} (at character ${parsed.at + 1})`,
        );
        return [];
      }
      return [{ type: "math", tokens: parsed.tokens }];
    }
    case "image":
      report(line, "a picture must be alone in its paragraph");
      return [];
    default:
      report(
        line,
        `${NOT_ALLOWED[node.type] ?? node.type} can't be used in lessons`,
      );
      return [];
  }
}

/** A text from the front matter (an objective, a question), as one line. */
function compileText(
  text: string,
  report: (line: number, message: string) => void,
): Line {
  const root = fromMarkdown(text, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  const [paragraph, ...more] = root.children;
  if (paragraph?.type !== "paragraph" || more.length > 0) {
    report(1, "must be one line of text");
    return [];
  }
  return compileLine(paragraph, report);
}

function lineOf(node: { position?: { start: { line: number } } }): number {
  return node.position?.start.line ?? 1;
}
