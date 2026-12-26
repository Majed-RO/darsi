import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { DIDNT_KNOW } from "./answer";
import {
  checkAnswer,
  collidingMisconceptions,
  generateItem,
  type ItemTemplate,
  itemProblems,
  itemTemplateSchema,
  itemText,
  MAX_ITEM_NUMBERS,
  MAX_NUMBER_NAME_LENGTH,
  MAX_TEMPLATE_MISCONCEPTIONS,
  skillTemplatesProblems,
  solutionSteps,
  TemplateError,
  templatesFileSchema,
  topLevel,
} from "./item";
import { MAX_SEED } from "./rng";

const seed = fc.integer({ min: 0, max: MAX_SEED });

const addThenMultiply = {
  id: "add-then-multiply",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "number",
  ranges: { a: [2, 9], b: [2, 9], c: [2, 9] },
  generate: (random) => ({
    a: random.int(2, 9),
    b: random.int(2, 9),
    c: random.int(2, 9),
  }),
  derived: ({ b, c }) => ({ bc: b * c }),
  answerOf: ({ a, b, c }) => a + b * c,
  question: "ما ناتج `{a} + {b} × {c}`؟",
  misconceptions: [
    {
      id: "left-to-right",
      answerOf: ({ a, b, c }) => (a + b) * c,
      message: "يبدو أنك جمعت أولًا.",
    },
    {
      id: "added-instead",
      answerOf: ({ a, b, c }) => a + b + c,
      message: "هل ضربت `{b} × {c}`؟",
    },
  ],
  hints: ["أي العمليتين نبدأ بها؟", "اضرب `{b} × {c}` أولًا."],
  solution: ["نضرب: `{b} × {c} = {bc}`.", "ثم نجمع: `{a} + {bc} = {answer}`."],
} satisfies ItemTemplate<"a" | "b" | "c">;

const smallest = {
  id: "smallest",
  version: 2,
  level: 2,
  reviewed: false,
  kind: "choice",
  ranges: { a: [-9, -1], b: [0, 0], c: [1, 9] },
  generate: (random) => ({ a: random.int(-9, -1), b: 0, c: random.int(1, 9) }),
  options: ["`{a}`", "`{b}`", "`{c}`"],
  answerOf: () => 0,
  question: "أي هذه الأعداد أصغر؟",
  misconceptions: [
    { id: "ignores-sign", answerOf: () => 1, message: "انتبه للإشارة." },
  ],
  hints: ["أين يقع كل عدد على خط الأعداد؟", "الأعداد السالبة أصغر من الصفر."],
  solution: ["`{a}` أصغر من `{b}` ومن `{c}`."],
} satisfies ItemTemplate<"a" | "b" | "c">;

const compare = {
  id: "compare-sums",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "compare",
  ranges: { a: [1, 9] },
  generate: (random) => ({ a: random.int(1, 9) }),
  answerOf: () => ">",
  question: "قارن: `{a} + 1` و`{a}`",
  misconceptions: [],
  hints: ["أيهما أكبر؟", "زدنا واحدًا."],
  solution: ["`{a} + 1 > {a}`"],
} satisfies ItemTemplate<"a">;

const trueFalse = {
  id: "is-it-twenty",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "true-false",
  ranges: {},
  generate: () => ({}),
  answerOf: () => false,
  question: "هل `2 + 3 × 4 = 20`؟",
  misconceptions: [
    { id: "left-to-right", answerOf: () => true, message: "نبدأ بالضرب." },
  ],
  hints: ["ابدأ بالضرب.", "`3 × 4 = 12`"],
  solution: ["`2 + 3 × 4 = 14`"],
} satisfies ItemTemplate;

const isLarger = {
  id: "is-it-larger",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "true-false",
  ranges: { a: [0, 9], b: [0, 9] },
  generate: (random) => ({ a: random.int(0, 9), b: random.int(0, 9) }),
  answerOf: ({ a, b }) => a > b,
  question: "هل `{a}` أكبر من `{b}`؟",
  misconceptions: [],
  hints: ["قارن بين العددين.", "أيهما بعد الآخر عند العدّ؟"],
  solution: ["نقارن `{a}` بالعدد `{b}`."],
  conclusion: {
    true: "العدد `{a}` أكبر من `{b}`.",
    false: "العدد `{a}` ليس أكبر من `{b}`.",
  },
} satisfies ItemTemplate<"a" | "b">;

const compareSizes = {
  id: "compare-sizes",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "compare",
  ranges: { a: [0, 9], b: [0, 9] },
  generate: (random) => ({ a: random.int(0, 9), b: random.int(0, 9) }),
  answerOf: ({ a, b }) => (a > b ? ">" : a < b ? "<" : "="),
  question: "قارن: `{a}` و`{b}`",
  misconceptions: [],
  hints: ["أيهما أكبر؟", "أيهما بعد الآخر عند العدّ؟"],
  solution: ["نقارن `{a}` بالعدد `{b}`."],
  conclusion: {
    "<": "إذن `{a} < {b}`.",
    "=": "إذن `{a} = {b}`.",
    ">": "إذن `{a} > {b}`.",
  },
} satisfies ItemTemplate<"a" | "b">;

const signOf = {
  id: "sign-of",
  version: 1,
  level: 1,
  reviewed: true,
  kind: "choice",
  ranges: { a: [-9, 9] },
  generate: (random) => ({ a: random.int(-9, 9) }),
  answerOf: ({ a }) => (a > 0 ? 0 : a < 0 ? 1 : 2),
  question: "ما نوع العدد `{a}`؟",
  options: ["موجب", "سالب", "صفر"],
  misconceptions: [],
  hints: ["انظر إلى الإشارة.", "أين يقع العدد على خط الأعداد؟"],
  solution: ["نبحث عن مكان العدد من الصفر."],
  conclusion: [
    "العدد `{a}` على يمين الصفر، فهو موجب.",
    "العدد `{a}` على يسار الصفر، فهو سالب.",
    "العدد هو الصفر نفسه.",
  ],
} satisfies ItemTemplate<"a">;

// Templates with named numbers can be used wherever any template is expected.
const templates: ItemTemplate[] = [
  addThenMultiply,
  smallest,
  compare,
  trueFalse,
];

/** A copy of a template with some fields changed, for the broken cases. */
const changed = (overrides: object) =>
  ({ ...addThenMultiply, ...overrides }) as ItemTemplate;

describe("generateItem", () => {
  it("makes the item's numbers and question from the seed", () => {
    const item = generateItem(addThenMultiply, 42);
    expect(item).toMatchObject({
      templateId: "add-then-multiply",
      templateVersion: 1,
      level: 1,
      kind: "number",
      seed: 42,
    });
    const { a, b, c } = item.numbers;
    expect(item.question.numberLine).toBeUndefined();
    expect(item.question.line[1]).toEqual({
      type: "math",
      tokens: [
        { type: "number", value: a },
        { type: "operator", operator: "+" },
        { type: "number", value: b },
        { type: "operator", operator: "×" },
        { type: "number", value: c },
      ],
    });
  });

  it("gives the same item for the same seed, for every kind", () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(...templates), (s, template) => {
        expect(generateItem(template, s)).toEqual(generateItem(template, s));
      }),
    );
  });

  it("shows a choice's options in a seeded order, each once, keeping its position", () => {
    const orders = new Set<string>();
    for (let s = 0; s < 50; s++) {
      const options = generateItem(smallest, s).options ?? [];
      expect(options.map((o) => o.index).sort()).toEqual([0, 1, 2]);
      const zero = options.find((o) => o.index === 1);
      expect(zero?.text).toEqual([
        { type: "math", tokens: [{ type: "number", value: 0 }] },
      ]);
      orders.add(options.map((o) => o.index).join());
    }
    expect(orders.size).toBe(6);
  });

  it("gives no options to other kinds", () => {
    expect(generateItem(compare, 1).options).toBeUndefined();
  });

  it.each([
    [
      "a number outside its range",
      { generate: () => ({ a: 1, b: 2, c: 2 }) },
      /outside 2 to 9/,
    ],
    [
      "a number that isn't whole",
      { generate: () => ({ a: 2.5, b: 2, c: 2 }) },
      /not a whole number/,
    ],
    [
      "a missing number",
      { generate: () => ({ a: 2, b: 2 }) },
      /not a whole number/,
    ],
    [
      "a number without a range",
      { generate: () => ({ a: 2, b: 2, c: 2, d: 2 }) },
      /"d" has no range/,
    ],
    [
      "a derived number reusing a name",
      { derived: () => ({ a: 1 }) },
      /reuses the name "a"/,
    ],
    [
      "a derived number named answer",
      { derived: () => ({ answer: 1 }) },
      /reuses the name "answer"/,
    ],
  ])("refuses %s", (_, overrides, message) => {
    expect(() => generateItem(changed(overrides), 1)).toThrow(message);
    expect(() => generateItem(changed(overrides), 1)).toThrow(TemplateError);
  });

  it("accepts a derived number with a name every object has", () => {
    const template = changed({ derived: () => ({ constructor: 1 }) });
    expect(() => generateItem(template, 1)).not.toThrow();
  });
});

describe("itemText", () => {
  it("fills derived numbers and a number question's answer", () => {
    const text = itemText(
      addThenMultiply,
      { a: 2, b: 3, c: 4 },
      "`{a} + {bc} = {answer}`",
    );
    expect(text).toEqual({
      line: [
        {
          type: "math",
          tokens: [
            { type: "number", value: 2 },
            { type: "operator", operator: "+" },
            { type: "number", value: 12 },
            { type: "operator", operator: "=" },
            { type: "number", value: 14 },
          ],
        },
      ],
    });
  });

  it("fills a text's number line with the same numbers", () => {
    const text = itemText(
      addThenMultiply,
      { a: 2, b: 3, c: 4 },
      {
        text: "نبدأ من `{a}`.",
        numberLine: {
          from: 0,
          to: 20,
          step: 2,
          points: [{ at: "a" }],
          arcs: [{ from: "a", to: "answer", arrow: true }],
        },
      },
    );
    expect(text.line).toHaveLength(3);
    expect(text.numberLine).toEqual({
      from: 0,
      to: 20,
      step: 2,
      points: [{ at: 2, label: true }],
      arcs: [{ from: 2, to: 14, label: true, arrow: true }],
    });
  });

  it("gives no answer to fill for other kinds", () => {
    expect(() => itemText(compare, { a: 1 }, "`{answer}`")).toThrow(
      /names no number/,
    );
  });
});

describe("checkAnswer", () => {
  const numbers = { a: 2, b: 3, c: 4 };

  it("accepts the right answer", () => {
    expect(checkAnswer(addThenMultiply, numbers, 14)).toEqual({
      correct: true,
    });
  });

  it("matches a wrong answer to its misconception", () => {
    expect(checkAnswer(addThenMultiply, numbers, 20)).toEqual({
      correct: false,
      misconception: { id: "left-to-right" },
    });
  });

  it("matches each misconception by its own wrong answer", () => {
    expect(checkAnswer(addThenMultiply, numbers, 9)).toEqual({
      correct: false,
      misconception: { id: "added-instead" },
    });
  });

  it("matches no misconception to another wrong answer", () => {
    expect(checkAnswer(addThenMultiply, numbers, 15)).toEqual({
      correct: false,
    });
  });

  it("takes a student not knowing as not right, with no misconception", () => {
    expect(checkAnswer(addThenMultiply, numbers, DIDNT_KNOW)).toEqual({
      correct: false,
    });
  });

  it("attributes an answer two misconceptions give to neither, naming both", () => {
    // 1 + 1 × 2 is 3, and both (1 + 1) × 2 and 1 + 1 + 2 give 4.
    expect(checkAnswer(addThenMultiply, { a: 1, b: 1, c: 2 }, 4)).toEqual({
      correct: false,
      ambiguous: ["left-to-right", "added-instead"],
    });
  });

  it("counts the right answer as right when a misconception gives it too", () => {
    // With c = 1, both orders give the same: 2 + 1 × 1 = (2 + 1) × 1 = 3.
    expect(checkAnswer(addThenMultiply, { a: 2, b: 1, c: 1 }, 3)).toEqual({
      correct: true,
    });
  });

  it("checks a choice by the option's position, and the other kinds by value", () => {
    expect(checkAnswer(smallest, { a: -3, b: 0, c: 5 }, 0)).toEqual({
      correct: true,
    });
    expect(checkAnswer(smallest, { a: -3, b: 0, c: 5 }, 1)).toEqual({
      correct: false,
      misconception: { id: "ignores-sign" },
    });
    expect(checkAnswer(compare, { a: 3 }, ">")).toEqual({ correct: true });
    expect(checkAnswer(compare, { a: 3 }, "<")).toEqual({ correct: false });
    expect(checkAnswer(trueFalse, {}, true)).toEqual({
      correct: false,
      misconception: { id: "left-to-right" },
    });
  });
});

describe("solutionSteps", () => {
  it("ends a true/false solution with the conclusion for the item's answer", () => {
    const [step] = isLarger.solution;
    expect(solutionSteps(isLarger, { a: 5, b: 3 })).toEqual([
      step,
      isLarger.conclusion.true,
    ]);
    expect(solutionSteps(isLarger, { a: 3, b: 3 })).toEqual([
      step,
      isLarger.conclusion.false,
    ]);
  });

  it("ends a comparison's solution with the finished comparison", () => {
    const last = (a: number, b: number) =>
      solutionSteps(compareSizes, { a, b }).at(-1);
    expect(last(3, 5)).toBe(compareSizes.conclusion["<"]);
    expect(last(4, 4)).toBe(compareSizes.conclusion["="]);
    expect(last(5, 3)).toBe(compareSizes.conclusion[">"]);
  });

  it("ends a choice's solution with the conclusion for its right option", () => {
    const last = (a: number) => solutionSteps(signOf, { a }).at(-1);
    expect(last(4)).toBe(signOf.conclusion[0]);
    expect(last(-4)).toBe(signOf.conclusion[1]);
    expect(last(0)).toBe(signOf.conclusion[2]);
  });

  it("gives the template's own steps without one", () => {
    expect(solutionSteps(trueFalse, {})).toEqual(trueFalse.solution);
    expect(solutionSteps(addThenMultiply, { a: 2, b: 3, c: 4 })).toEqual(
      addThenMultiply.solution,
    );
  });

  it("is a form the schema accepts", () => {
    expect(itemTemplateSchema.safeParse(isLarger).success).toBe(true);
    expect(itemTemplateSchema.safeParse(compareSizes).success).toBe(true);
    expect(itemTemplateSchema.safeParse(signOf).success).toBe(true);
  });
});

describe("collidingMisconceptions", () => {
  it("groups the misconceptions that give the same answer on an item", () => {
    expect(
      collidingMisconceptions(addThenMultiply, { a: 1, b: 1, c: 2 }),
    ).toEqual([["left-to-right", "added-instead"]]);
  });

  it("finds none when each gives its own answer, or there's only one", () => {
    expect(
      collidingMisconceptions(addThenMultiply, { a: 2, b: 3, c: 4 }),
    ).toEqual([]);
    expect(collidingMisconceptions(smallest, { a: -3, b: 0, c: 5 })).toEqual(
      [],
    );
  });

  it("leaves out misconceptions that give the right answer, which is simply right", () => {
    const { answerOf } = addThenMultiply;
    const right = changed({
      misconceptions: [
        { id: "one", answerOf, message: "." },
        { id: "other", answerOf, message: "." },
      ],
    });
    expect(collidingMisconceptions(right, { a: 2, b: 3, c: 4 })).toEqual([]);
  });

  it("tells answers of different types apart", () => {
    const mixed = changed({
      misconceptions: [
        { id: "one", answerOf: () => 1, message: "." },
        { id: "other", answerOf: () => "1", message: "." },
      ],
    });
    expect(collidingMisconceptions(mixed, { a: 2, b: 3, c: 4 })).toEqual([]);
  });
});

describe("itemProblems", () => {
  it("finds nothing wrong with sound templates", () => {
    fc.assert(
      fc.property(seed, fc.constantFrom(...templates), (s, template) => {
        expect(itemProblems(template, s)).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });

  it("reports a number outside its range, with the seed", () => {
    expect(
      itemProblems(
        changed({ ranges: { a: [10, 20], b: [2, 9], c: [2, 9] } }),
        7,
      ),
    ).toEqual([expect.stringMatching(/^seed 7: .*outside 10 to 20/)]);
  });

  it("reports a generator that doesn't depend on the seed alone", () => {
    let calls = 0;
    const template = changed({
      generate: () => ({ a: 2 + (calls++ % 2), b: 2, c: 2 }),
    });
    expect(itemProblems(template, 1)).toContain(
      "seed 1: the same seed gave a different item",
    );
  });

  it("reports a generator that fails when the item is made again", () => {
    let calls = 0;
    const template = changed({
      generate: () => {
        if (calls++ > 0) throw new Error("only once");
        return { a: 2, b: 2, c: 2 };
      },
    });
    expect(itemProblems(template, 1)).toEqual([
      "seed 1: the template failed: Error: only once",
    ]);
  });

  it("reports an answer of the wrong kind", () => {
    // The worked solution's {answer} can't be filled with it either.
    expect(itemProblems(changed({ answerOf: () => 1.5 }), 1)).toEqual([
      "seed 1: the answer is 1.5, not a number answer",
      'seed 1: step 2 of the solution: "{answer}" is 1.5, which isn\'t a whole number',
    ]);
    expect(itemProblems({ ...smallest, answerOf: () => 3 }, 1)).toEqual([
      "seed 1: the answer is 3, not a choice answer",
    ]);
  });

  it("reports a misconception's answer of the wrong kind", () => {
    const template = changed({
      misconceptions: [{ id: "odd", answerOf: () => "x", message: "خطأ." }],
    });
    expect(itemProblems(template, 1)).toEqual([
      'seed 1: the misconception "odd"\'s answer is x, not a number answer',
    ]);
  });

  it("reports a template that throws, instead of throwing", () => {
    const failing = () => {
      throw new Error("boom");
    };
    expect(itemProblems(changed({ generate: failing }), 1)).toEqual([
      "seed 1: the template failed: Error: boom",
    ]);
    expect(itemProblems(changed({ answerOf: failing }), 1)[0]).toMatch(
      /failed: Error: boom/,
    );
  });

  it("reports a text that can't be filled", () => {
    expect(itemProblems(changed({ hints: ["`{z}`", "تلميح."] }), 1)).toEqual([
      'seed 1: hint 1: "{z}" names no number of this item',
    ]);
    expect(itemProblems(changed({ solution: ["`{a} -{b}`"] }), 1)[0]).toMatch(
      /can't be read/,
    );
  });

  it("reports a conclusion whose math can't be read, whatever the item's answer", () => {
    const template: ItemTemplate = {
      ...isLarger,
      conclusion: { ...isLarger.conclusion, false: "`{a} -{b}`" },
    };
    const larger = { ...template, generate: () => ({ a: 5, b: 3 }) };
    const equal = { ...template, generate: () => ({ a: 3, b: 3 }) };
    expect(itemProblems(equal, 1)).toHaveLength(1);
    expect(itemProblems(equal, 1)[0]).toMatch(
      /^seed 1: step 2 of the solution: .*can't be read/,
    );
    expect(itemProblems(larger, 1)).toHaveLength(1);
  });

  it("reports a conclusion's unknown number on every item, whatever its answer", () => {
    const template: ItemTemplate = {
      ...isLarger,
      conclusion: { ...isLarger.conclusion, false: "`{z}`" },
    };
    const larger = { ...template, generate: () => ({ a: 5, b: 3 }) };
    const equal = { ...template, generate: () => ({ a: 3, b: 3 }) };
    expect(itemProblems(larger, 1)).toEqual([
      'seed 1: the conclusion for false: "z" names no number',
    ]);
    // Reported once, as the step it is, on an item that shows it.
    expect(itemProblems(equal, 1)).toEqual([
      'seed 1: step 2 of the solution: "{z}" names no number of this item',
    ]);
  });

  it("reports an unknown number in a conclusion's number line, or in a choice's list", () => {
    const drawn: ItemTemplate = {
      ...isLarger,
      generate: () => ({ a: 5, b: 3 }),
      conclusion: {
        ...isLarger.conclusion,
        false: {
          text: "انظر إلى الخط.",
          numberLine: { from: 0, to: 9, points: [{ at: "z" }] },
        },
      },
    };
    expect(itemProblems(drawn, 1)).toEqual([
      'seed 1: the conclusion for false: "z" names no number',
    ]);
    const listed: ItemTemplate = {
      ...signOf,
      generate: () => ({ a: 4 }),
      conclusion: [...signOf.conclusion.slice(0, 2), "العدد `{zero}`."],
    };
    expect(itemProblems(listed, 1)).toEqual([
      'seed 1: the conclusion for 2: "zero" names no number',
    ]);
  });

  it("reports an answer that throws once, with a conclusion too", () => {
    const template: ItemTemplate = {
      ...isLarger,
      answerOf: () => {
        throw new Error("boom");
      },
    };
    expect(itemProblems(template, 1)).toEqual([
      "seed 1: the template failed: Error: boom",
    ]);
  });

  it("reports two options that read the same", () => {
    expect(
      itemProblems({ ...smallest, options: ["`{b}`", "`{b}`", "`{c}`"] }, 1),
    ).toEqual(["seed 1: two options read the same"]);
  });
});

describe("itemProblems, on number lines", () => {
  // The distance between a number and its opposite, on a line from -6 to 6.
  const apart = {
    id: "opposites-apart",
    version: 1,
    level: 1,
    reviewed: true,
    kind: "number",
    ranges: { a: [1, 6] },
    generate: (random) => ({ a: random.int(1, 6) }),
    derived: ({ a }) => ({ opposite: -a }),
    answerOf: ({ a }) => 2 * a,
    question: {
      text: "ما المسافة بين العددين المحدّدين؟",
      numberLine: {
        from: -6,
        to: 6,
        points: [{ at: "a" }, { at: "opposite" }],
      },
    },
    misconceptions: [
      {
        id: "not-doubled",
        answerOf: ({ a }) => a,
        message: "هذه مسافة أحد العددين عن الصفر.",
      },
    ],
    hints: ["عُدّ العلامات بين العددين.", "ابدأ من الصفر."],
    solution: [
      {
        text: "المسافة `{answer}`.",
        numberLine: {
          from: -6,
          to: 6,
          arcs: [{ from: "opposite", to: "a" }],
        },
      },
    ],
  } satisfies ItemTemplate<"a">;

  const line = (spec: object) => ({
    text: "انظر.",
    numberLine: { from: -12, to: 12, step: 2, ...spec },
  });
  /** The template with a = 1, so the answer is 2, and other changes. */
  const apartWith = (overrides: object) =>
    ({ ...apart, generate: () => ({ a: 1 }), ...overrides }) as ItemTemplate;

  it("accepts drawings that show the answer only in the worked solution", () => {
    fc.assert(
      fc.property(seed, (s) => {
        expect(itemProblems(apart, s)).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });

  it("lets the question mark the answer with a point that hides its number", () => {
    const marked = changed({
      answerOf: ({ a }: { a: number }) => a,
      question: {
        text: "ما العدد المحدّد؟",
        numberLine: { from: 0, to: 12, points: [{ at: "a", label: false }] },
      },
    });
    expect(itemProblems(marked, 1)).toEqual([]);
  });

  it("refuses a question that shows the answer", () => {
    expect(itemProblems(apartWith({}), 1)).toEqual([]);
    expect(
      itemProblems(
        apartWith({ question: line({ points: [{ at: "answer" }] }) }),
        1,
      ),
    ).toContain("seed 1: the question's number line shows the answer, 2");
    expect(
      itemProblems(apartWith({ question: line({ points: [{ at: 2 }] }) }), 1),
    ).toEqual(["seed 1: the question's number line shows the answer, 2"]);
  });

  it("refuses a hint or a message that shows the answer, even by a point that hides its number", () => {
    const hidden = line({ points: [{ at: 2, label: false }] });
    expect(itemProblems(apartWith({ hints: [hidden, "تلميح."] }), 1)).toEqual([
      "seed 1: hint 1's number line shows the answer, 2",
    ]);
    expect(
      itemProblems(
        apartWith({
          misconceptions: [{ ...apart.misconceptions[0], message: hidden }],
        }),
        1,
      ),
    ).toEqual([
      "seed 1: the misconception \"not-doubled\"'s message's number line shows the answer, 2",
    ]);
  });

  it("refuses an arc that ends at the answer, or shows it as its length", () => {
    const ending = line({ arcs: [{ from: 0, to: 2, label: false }] });
    expect(itemProblems(apartWith({ hints: ["تلميح.", ending] }), 1)).toEqual([
      "seed 1: hint 2's number line shows the answer, 2",
    ]);
    const long = line({ arcs: [{ from: "opposite", to: "a" }] });
    expect(itemProblems(apartWith({ hints: ["تلميح.", long] }), 1)).toEqual([
      "seed 1: hint 2's number line shows the answer, 2",
    ]);
    // The same arc, with its length hidden, ends at -1 and 1.
    const hiddenLength = line({
      arcs: [{ from: "opposite", to: "a", label: false }],
    });
    expect(
      itemProblems(apartWith({ hints: ["تلميح.", hiddenLength] }), 1),
    ).toEqual([]);
  });

  it("checks a choice against the number its right option shows alone", () => {
    // The right option is `{a}`, a negative number.
    const { a } = generateItem(smallest, 1).numbers;
    const showing = (at: string) =>
      ({
        ...smallest,
        hints: [line({ points: [{ at }] }), "تلميح."],
      }) as ItemTemplate;
    expect(itemProblems(showing("a"), 1)).toEqual([
      `seed 1: hint 1's number line shows the answer, ${a}`,
    ]);
    expect(itemProblems(showing("c"), 1)).toEqual([]);
    // A bold number is still the option's only number.
    const bold = {
      ...showing("a"),
      options: ["**`{a}`**", "`{b}`", "`{c}`"],
    } as ItemTemplate;
    expect(itemProblems(bold, 1)).toEqual([
      `seed 1: hint 1's number line shows the answer, ${a}`,
    ]);
  });

  it("reports a drawing that can't be drawn, with its text", () => {
    expect(
      itemProblems(
        apartWith({ hints: ["تلميح.", line({ from: 6, to: -6 })] }),
        1,
      ),
    ).toEqual([
      "seed 1: hint 2: the number line runs from 6 to -6: it must run from the smaller number to the larger",
    ]);
    expect(
      itemProblems(apartWith({ question: line({ points: [{ at: "z" }] }) }), 1),
    ).toEqual([
      'seed 1: the number line\'s point, "z", names no number of this item',
    ]);
  });
});

describe("skillTemplatesProblems and topLevel", () => {
  const at = (...levels: (1 | 2 | 3)[]) =>
    levels.map((level, i) => ({ id: `t${i}`, level }));

  it.each([[at(1)], [at(1, 2)], [at(2, 1, 3, 3)]])(
    "accepts levels %j",
    (templates) => {
      expect(skillTemplatesProblems(templates)).toEqual([]);
    },
  );

  it("refuses levels that don't start at 1", () => {
    expect(skillTemplatesProblems(at(2))).toEqual([
      expect.stringMatching(/skip 1/),
    ]);
  });

  it("refuses a gap between levels", () => {
    expect(skillTemplatesProblems(at(1, 3))).toEqual([
      expect.stringMatching(/skip 2/),
    ]);
  });

  it("refuses an ID used twice, and a skill without templates", () => {
    expect(
      skillTemplatesProblems([
        { id: "x", level: 1 },
        { id: "x", level: 1 },
      ]),
    ).toEqual(['the template "x" is defined twice']);
    expect(skillTemplatesProblems([])).toEqual([
      "a skill needs at least one template",
    ]);
  });

  it("finds a skill's top level", () => {
    expect(topLevel(at(1))).toBe(1);
    expect(topLevel(at(2, 1, 3))).toBe(3);
  });
});

describe("itemTemplateSchema", () => {
  const issues = (template: object) => {
    const parsed = itemTemplateSchema.safeParse(template);
    return parsed.success
      ? []
      : parsed.error.issues.map((issue) => issue.message);
  };

  /** A template's misconceptions, `count` of them. */
  const misconceptions = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: `m${i}`,
      answerOf: (): number => i,
      message: "خطأ.",
    }));

  it("accepts every kind of template", () => {
    expect(templatesFileSchema.safeParse(templates).success).toBe(true);
  });

  it.each([
    [
      "a question that gives the answer",
      { question: "`{answer}`" },
      /only the worked solution/,
    ],
    [
      "a hint that gives the answer",
      { hints: ["`{answer}`", "تلميح."] },
      /only the worked solution/,
    ],
    ["a malformed text", { question: "اجمع 2" }, /digit outside math/],
    [
      "options on a number question",
      { options: ["`1`", "`2`"] },
      /a choice has 2 to 4 options/,
    ],
    [
      "a range named answer",
      { ranges: { answer: [1, 2] } },
      /the answer's name/,
    ],
    [
      "a range backwards",
      { ranges: { a: [9, 2] } },
      /smallest value comes first/,
    ],
    ["a level 4", { level: 4 }, /./],
    ["a version 0", { version: 0 }, /./],
    ["a field it doesn't know", { hint: "تلميح." }, /./],
    [
      "a misconception's review that isn't an ID",
      {
        misconceptions: [
          { id: "x", answerOf: () => 1, message: "خطأ.", review: "Multiply" },
        ],
      },
      /./,
    ],
    ["a solution without steps", { solution: [] }, /./],
    [
      "a conclusion on a number question",
      { conclusion: { true: "صحيح.", false: "خطأ." } },
      /a number question has no conclusion/,
    ],
    [
      "a choice's conclusion without a text for each option",
      { kind: "choice", options: ["نعم", "لا"], conclusion: ["نعم."] },
      /a text for each option/,
    ],
    [
      "a choice's conclusion that isn't a list",
      {
        kind: "choice",
        options: ["نعم", "لا"],
        conclusion: { 0: "نعم.", 1: "لا." },
      },
      /a text for each option/,
    ],
    [
      "a conclusion for one answer only",
      { kind: "true-false", conclusion: { true: "صحيح." } },
      /a text for each answer: true, false/,
    ],
    [
      "a comparison's conclusion with another kind's answers",
      { kind: "compare", conclusion: { true: "صحيح.", false: "خطأ." } },
      /a text for each answer: <, =, >/,
    ],
    [
      "a generator that isn't a function",
      { generate: 3 },
      /must be a function/,
    ],
  ])("refuses %s", (_, overrides, message) => {
    expect(issues({ ...addThenMultiply, ...overrides })).toEqual(
      expect.arrayContaining([expect.stringMatching(message)]),
    );
  });

  // What an attempt records of its item must stay within its bounds (ADR 015).
  const pastTheBounds: [string, object, RegExp][] = [
    [
      "too many numbers",
      {
        ranges: Object.fromEntries(
          Array.from({ length: MAX_ITEM_NUMBERS + 1 }, (_, i) => [
            `n${i}`,
            [1, 9],
          ]),
        ),
      },
      /at most 20 numbers/,
    ],
    [
      "a number's name too long",
      { ranges: { ["a".repeat(MAX_NUMBER_NAME_LENGTH + 1)]: [1, 9] } },
      /at most 60 characters/,
    ],
    [
      "too many misconceptions",
      { misconceptions: misconceptions(MAX_TEMPLATE_MISCONCEPTIONS + 1) },
      /at most 20 misconceptions/,
    ],
  ];

  it.each(pastTheBounds)("refuses %s", (_, overrides, message) => {
    expect(issues({ ...addThenMultiply, ...overrides })).toEqual(
      expect.arrayContaining([expect.stringMatching(message)]),
    );
  });

  it("accepts a template at every bound", () => {
    const names = Array.from({ length: MAX_ITEM_NUMBERS }, (_, i) =>
      `${String.fromCharCode(97 + i)}`.padEnd(MAX_NUMBER_NAME_LENGTH, "n"),
    );
    expect(
      issues({
        ...addThenMultiply,
        ranges: Object.fromEntries(names.map((name) => [name, [1, 9]])),
        misconceptions: misconceptions(MAX_TEMPLATE_MISCONCEPTIONS),
      }),
    ).toEqual([]);
  });

  describe("texts with a number line", () => {
    const drawn = (numberLine: object, text = "انظر.") => ({
      text,
      numberLine,
    });
    const range = { from: -6, to: 6 };

    it("accepts one on the question, a message, a hint and a solution step", () => {
      expect(
        issues({
          ...addThenMultiply,
          question: drawn({ ...range, points: [{ at: "a", label: false }] }),
          misconceptions: [
            {
              id: "x",
              answerOf: () => 1,
              message: drawn({ ...range, arcs: [{ from: 0, to: "b" }] }),
            },
          ],
          hints: ["تلميح.", drawn({ ...range, step: 2 })],
          solution: [
            drawn({
              ...range,
              arcs: [{ from: "a", to: "answer", arrow: true }],
            }),
          ],
        }),
      ).toEqual([]);
    });

    it.each([
      [
        "a hint's line that names the answer",
        { hints: [drawn({ ...range, points: [{ at: "answer" }] }), "تلميح."] },
        /only the worked solution's number lines/,
      ],
      [
        "a question's line that names the answer",
        { question: drawn({ from: "answer", to: 9 }) },
        /only the worked solution's number lines/,
      ],
      [
        "a mistake in the text beside a line",
        { question: drawn(range, "اجمع 2") },
        /digit outside math/,
      ],
      [
        "a number that isn't a name or a whole number",
        { hints: [drawn({ from: "2a", to: 6 }), "تلميح."] },
        /a number's name/,
      ],
      [
        "a field a line doesn't have",
        { hints: [drawn({ ...range, ticks: 3 }), "تلميح."] },
        /./,
      ],
      ["a text that's neither", { question: 3 }, /./],
    ])("refuses %s", (_, overrides, message) => {
      expect(issues({ ...addThenMultiply, ...overrides })).toEqual(
        expect.arrayContaining([expect.stringMatching(message)]),
      );
    });

    it("refuses a line on a choice's option", () => {
      expect(
        issues({
          ...smallest,
          options: [drawn(range, "`{a}`"), "`{b}`", "`{c}`"],
        }),
      ).not.toEqual([]);
    });
  });

  it("refuses a choice without options, or with too many", () => {
    expect(issues({ ...smallest, options: undefined })).toEqual([
      expect.stringMatching(/a choice has 2 to 4 options/),
    ]);
    expect(
      issues({ ...smallest, options: ["`1`", "`2`", "`3`", "`4`", "`5`"] }),
    ).not.toEqual([]);
  });

  it("refuses a misconception named twice", () => {
    const twice = [
      addThenMultiply.misconceptions[0],
      addThenMultiply.misconceptions[0],
    ];
    expect(issues({ ...addThenMultiply, misconceptions: twice })).toEqual([
      'the misconception "left-to-right" is named twice: a template names each entry once',
    ]);
  });

  it("refuses a skill to review on a misconception: it's the library entry's", () => {
    const [first] = addThenMultiply.misconceptions;
    expect(
      issues({
        ...addThenMultiply,
        misconceptions: [{ ...first, review: "multiply" }],
      }),
    ).toEqual([expect.stringMatching(/review/)]);
  });

  it("refuses a file without templates", () => {
    expect(templatesFileSchema.safeParse([]).success).toBe(false);
  });
});
