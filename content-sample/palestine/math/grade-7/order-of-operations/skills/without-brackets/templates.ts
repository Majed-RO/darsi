import type { ItemTemplate } from "@/domain/item";

export const addThenMultiply = {
  id: "add-then-multiply",
  version: 1,
  level: 1,
  pattern: "several-operations",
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
      message: "يبدو أنك جمعت أولًا. في هذه العبارة نبدأ بالضرب، ثم نجمع.",
    },
    {
      id: "added-instead",
      answerOf: ({ a, b, c }) => a + b + c,
      message: "يبدو أنك جمعت `{b}` و`{c}` بدل أن تضربهما.",
    },
  ],
  hints: [
    "أي العمليتين نبدأ بها: الجمع أم الضرب؟",
    "ابدأ بالضرب `{b} × {c}`، ثم أضف الناتج إلى `{a}`.",
  ],
  solution: [
    "نضرب أولًا: `{b} × {c} = {bc}`.",
    "ثم نجمع: `{a} + {bc} = {answer}`.",
  ],
} satisfies ItemTemplate<"a" | "b" | "c">;

export const subtractMultiplyAdd = {
  id: "subtract-multiply-add",
  version: 1,
  level: 2,
  pattern: "several-operations",
  reviewed: true,
  kind: "number",
  // a is larger than b × c, so every step stays a positive number.
  ranges: { a: [5, 34], b: [2, 5], c: [2, 5], d: [1, 9] },
  generate: (random) => {
    const b = random.int(2, 5);
    const c = random.int(2, 5);
    return { a: b * c + random.int(1, 9), b, c, d: random.int(1, 9) };
  },
  derived: ({ a, b, c }) => ({ bc: b * c, rest: a - b * c }),
  answerOf: ({ a, b, c, d }) => a - b * c + d,
  question: "ما ناتج `{a} - {b} × {c} + {d}`؟",
  misconceptions: [
    {
      id: "left-to-right",
      answerOf: ({ a, b, c, d }) => (a - b) * c + d,
      message: "يبدو أنك طرحت أولًا. نبدأ بالضرب، ثم نطرح ونجمع.",
    },
    {
      id: "added-before-subtracting",
      answerOf: ({ a, b, c, d }) => a - (b * c + d),
      message:
        "يبدو أنك جمعت قبل أن تطرح. بعد الضرب نطرح ونجمع بالترتيب، من اليمين إلى اليسار.",
    },
  ],
  hints: [
    "ما العملية التي نبدأ بها؟",
    "اضرب `{b} × {c}` أولًا، ثم أكمل من اليمين إلى اليسار.",
  ],
  solution: [
    "نضرب أولًا: `{b} × {c} = {bc}`.",
    "ثم نطرح: `{a} - {bc} = {rest}`.",
    "ثم نجمع: `{rest} + {d} = {answer}`.",
  ],
} satisfies ItemTemplate<"a" | "b" | "c" | "d">;

const templates = [addThenMultiply, subtractMultiplyAdd];
export default templates;
