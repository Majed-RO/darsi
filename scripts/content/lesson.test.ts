import { describe, expect, it } from "vitest";

import type { Lesson } from "../../domain/content.ts";
import { compileAnotherWay, compileLesson, type ReadAsset } from "./lesson.ts";

const FRONT_MATTER = `---
reviewed: true
objective: أجد ناتج \`2 + 3\`
check:
  question: ما ناتج \`4 × 5\`؟
  answer: "\`20\`"
---
`;

const SVG = new TextEncoder().encode("<svg/>");
const noAssets: ReadAsset = () => undefined;
const assets: ReadAsset = (name) =>
  name === "number-line.svg" ? SVG : undefined;

function compiled(markdown: string, readAsset: ReadAsset = noAssets): Lesson {
  const result = compileLesson(markdown, readAsset);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.lesson;
}

/** The problems found in a lesson, as "line: message". */
function problems(markdown: string, readAsset: ReadAsset = noAssets): string[] {
  const result = compileLesson(markdown, readAsset);
  return result.ok
    ? []
    : result.problems.map(({ line, message }) => `${line}: ${message}`);
}

const text = (value: string) => ({ type: "text", text: value });
const num = (value: number) => ({ type: "number", value });

describe("compileLesson", () => {
  it("compiles the front matter's texts, with their math", () => {
    const result = compileLesson(`${FRONT_MATTER}\nشرح.\n`, noAssets);
    expect(result).toMatchObject({
      ok: true,
      reviewed: true,
      lesson: {
        objective: [
          text("أجد ناتج "),
          {
            type: "math",
            tokens: [num(2), { type: "operator", operator: "+" }, num(3)],
          },
        ],
        check: {
          question: [
            text("ما ناتج "),
            {
              type: "math",
              tokens: [num(4), { type: "operator", operator: "×" }, num(5)],
            },
            text("؟"),
          ],
          answer: [{ type: "math", tokens: [num(20)] }],
        },
      },
    });
  });

  it("gives the review state as written", () => {
    const draft = FRONT_MATTER.replace("reviewed: true", "reviewed: false");
    expect(compileLesson(`${draft}\nشرح.\n`, noAssets)).toMatchObject({
      ok: true,
      reviewed: false,
    });
  });

  it("compiles paragraphs, joining a paragraph's lines with spaces", () => {
    expect(
      compiled(`${FRONT_MATTER}\nسطر أول\nوسطر ثانٍ.\n\nفقرة ثانية.\n`).body,
    ).toEqual([
      { type: "paragraph", children: [text("سطر أول وسطر ثانٍ.")] },
      { type: "paragraph", children: [text("فقرة ثانية.")] },
    ]);
  });

  it("keeps a line with a | that isn't a table as text", () => {
    expect(compiled(`${FRONT_MATTER}\nأ | ب\n`).body).toEqual([
      { type: "paragraph", children: [text("أ | ب")] },
    ]);
  });

  it("compiles headings, lists and bold text with math", () => {
    const body = compiled(
      `${FRONT_MATTER}
## مثال

- **الخطوة \`1\`:** نضرب أولًا.
- ثم نجمع.

1. أول
2. ثانٍ
`,
    ).body;
    expect(body).toEqual([
      { type: "heading", children: [text("مثال")] },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              type: "strong",
              children: [
                text("الخطوة "),
                { type: "math", tokens: [num(1)] },
                text(":"),
              ],
            },
            text(" نضرب أولًا."),
          ],
          [text("ثم نجمع.")],
        ],
      },
      {
        type: "list",
        ordered: true,
        items: [[text("أول")], [text("ثانٍ")]],
      },
    ]);
  });

  it("compiles math with negatives and subtraction", () => {
    const [paragraph] = compiled(`${FRONT_MATTER}\n\`-6 - -5 = -1\`\n`).body;
    expect(paragraph).toEqual({
      type: "paragraph",
      children: [
        {
          type: "math",
          tokens: [
            num(-6),
            { type: "operator", operator: "-" },
            num(-5),
            { type: "operator", operator: "=" },
            num(-1),
          ],
        },
      ],
    });
  });

  it("keeps a picture from the unit's assets inside the lesson", () => {
    const [image] = compiled(
      `${FRONT_MATTER}\n![خط الأعداد](number-line.svg)\n`,
      assets,
    ).body;
    expect(image).toEqual({
      type: "image",
      src: `data:image/svg+xml;base64,${Buffer.from(SVG).toString("base64")}`,
      alt: "خط الأعداد",
    });
  });

  describe("refuses", () => {
    it("a lesson without front matter", () => {
      expect(problems("شرح.\n")).toEqual([
        '1: a lesson starts with its front matter between "---" lines',
      ]);
    });

    it("a lesson with nothing after its front matter", () => {
      expect(problems(FRONT_MATTER)).toEqual([
        "1: the lesson has nothing after its front matter",
      ]);
    });

    it("front matter that isn't valid YAML", () => {
      const [problem] = problems("---\nreviewed: [\n---\n\nشرح.\n");
      expect(problem).toMatch(/^1: the front matter isn't valid YAML/);
    });

    it("a front matter text starting with math, without quotes", () => {
      const unquoted = FRONT_MATTER.replace('"`20`"', "`20`");
      expect(problems(`${unquoted}\nشرح.\n`)).toEqual([
        '6: a text that starts with ` must be in double quotes, like answer: "`20`"',
      ]);
    });

    it("front matter that misses or misspells a field", () => {
      const broken = FRONT_MATTER.replace("reviewed: true", "reveiwed: true");
      expect(problems(`${broken}\nشرح.\n`)).toEqual([
        expect.stringMatching(/^1: front matter reviewed: /),
        expect.stringMatching(/^1: front matter: .*reveiwed/),
      ]);
    });

    it("a digit outside backticks, in the body or the front matter", () => {
      expect(problems(`${FRONT_MATTER}\nالعدد 5 موجب.\n`)).toEqual([
        '9: a digit outside backticks: write every number as math, like `5` (in "العدد 5 موجب.")',
      ]);
      // Arabic-Indic, Persian, fullwidth and Devanagari digits.
      for (const digit of ["٥", "۵", "５", "५"]) {
        expect(problems(`${FRONT_MATTER}\nالعدد ${digit} موجب.\n`)).toEqual([
          expect.stringMatching(/^9: a digit outside backticks/),
        ]);
      }
      const objective = FRONT_MATTER.replace("`2 + 3`", "2 + 3");
      expect(problems(`${objective}\nشرح.\n`)).toEqual([
        expect.stringMatching(/^1: objective: a digit outside backticks/),
      ]);
    });

    it("unclear math, naming the expression and the place", () => {
      expect(problems(`${FRONT_MATTER}\nنحسب \`6-5\`.\n`)).toEqual([
        '9: math `6-5`: a "-" must be attached to its number for a negative (-5), or have a space on each side for subtraction (6 - 5) (at character 2)',
      ]);
    });

    it.each([
      [
        "|3 + 2",
        'the absolute value bars don\'t pair up: each "|" needs another one to close it, inside the same brackets (at character 7)',
      ],
      [
        "|2 + |3||",
        "absolute value bars can't go inside other bars, since which bar closes which would be unclear (at character 6)",
      ],
      ["||", "a number is missing (at character 2)"],
    ])("bars that can't be read: %s", (math, message) => {
      expect(problems(`${FRONT_MATTER}\nنحسب \`${math}\`.\n`)).toEqual([
        `9: math \`${math}\`: ${message}`,
      ]);
    });

    it.each([
      ["# عنوان", 'only "##" headings are allowed'],
      ["### عنوان", 'only "##" headings are allowed'],
      ["*مائل*", "italic text (use **bold**) can't be used in lessons"],
      ["[رابط](https://example.com)", "links can't be used in lessons"],
      ["> اقتباس", "quotes can't be used in lessons"],
      ["```\ncode\n```", "code blocks can't be used in lessons"],
      ["***", "horizontal lines can't be used in lessons"],
      ["<b>نص</b>", "HTML can't be used in lessons"],
      [
        "| أ | ب |\n| --- | --- |\n| ج | د |",
        "tables can't be used in lessons",
      ],
      ["3. ثالث\n4. رابع", "a numbered list must start at 1"],
      [
        "**عريض *ومائل***",
        "italic text (use **bold**) can't be used in lessons",
      ],
      [
        "- أول\n  - داخلي",
        "each list item must be one line of text, with no list inside",
      ],
      [
        "نص ![صورة](number-line.svg)",
        "a picture must be alone in its paragraph",
      ],
    ])("%j", (markdown, message) => {
      expect(problems(`${FRONT_MATTER}\n${markdown}\n`, assets)).toEqual([
        `9: ${message}`,
      ]);
    });

    it("a table in a front matter text", () => {
      const question = FRONT_MATTER.replace(
        "question: ما ناتج `4 × 5`؟",
        'question: "| أ |\\n| --- |\\n| ب |"',
      );
      expect(question).not.toBe(FRONT_MATTER);
      expect(problems(`${question}\nشرح.\n`)).toEqual([
        "1: check.question: must be one line of text",
      ]);
    });

    it("a picture that isn't a named SVG of the assets folder", () => {
      expect(problems(`${FRONT_MATTER}\n![خط](../x.png)\n`, assets)).toEqual([
        `9: a picture must be an SVG file of the unit's assets folder, named like "number-line.svg" (found "../x.png")`,
      ]);
      expect(problems(`${FRONT_MATTER}\n![خط](missing.svg)\n`, assets)).toEqual(
        [`9: the unit's assets folder has no "missing.svg"`],
      );
    });

    it("a picture without a description", () => {
      expect(
        problems(`${FRONT_MATTER}\n![](number-line.svg)\n`, assets),
      ).toEqual([
        "9: a picture needs a description: ![what it shows](file.svg)",
      ]);
    });

    it("and reports every problem at once", () => {
      expect(
        problems(`${FRONT_MATTER}\n# عنوان\n\nالعدد 5.\n\n\`1 +\`\n`),
      ).toHaveLength(3);
    });
  });
});

describe("compileAnotherWay", () => {
  const REVIEWED = "---\nreviewed: true\n---\n";

  /** The problems found in a second explanation, as "line: message". */
  function anotherWayProblems(markdown: string): string[] {
    const result = compileAnotherWay(markdown, assets);
    return result.ok
      ? []
      : result.problems.map(({ line, message }) => `${line}: ${message}`);
  }

  it("compiles the body like a lesson's, pictures included, with its review state", () => {
    const result = compileAnotherWay(
      `${REVIEWED}\nعلى خط الأعداد: \`-3\`.\n\n![خط الأعداد](number-line.svg)\n`,
      assets,
    );
    expect(result).toEqual({
      ok: true,
      reviewed: true,
      body: [
        {
          type: "paragraph",
          children: [
            text("على خط الأعداد: "),
            { type: "math", tokens: [num(-3)] },
            text("."),
          ],
        },
        expect.objectContaining({ type: "image", alt: "خط الأعداد" }),
      ],
    });
    expect(
      compileAnotherWay("---\nreviewed: false\n---\n\nشرح.\n", assets),
    ).toMatchObject({ ok: true, reviewed: false });
  });

  it("refuses an objective or a quick check, which stay the lesson's", () => {
    expect(anotherWayProblems(`${FRONT_MATTER}\nشرح.\n`)).toEqual([
      expect.stringMatching(/^1: front matter: .*objective/),
    ]);
  });

  it("refuses a file without front matter, or with nothing after it", () => {
    expect(anotherWayProblems("شرح.\n")).toEqual([
      '1: a second explanation starts with its front matter between "---" lines',
    ]);
    expect(anotherWayProblems(REVIEWED)).toEqual([
      "1: the second explanation has nothing after its front matter",
    ]);
  });

  it("refuses what a lesson refuses, on its line", () => {
    expect(anotherWayProblems(`${REVIEWED}\n# عنوان\n\nالعدد 5.\n`)).toEqual([
      `5: only "##" headings are allowed`,
      expect.stringMatching(/^7: a digit outside backticks/),
    ]);
  });
});
