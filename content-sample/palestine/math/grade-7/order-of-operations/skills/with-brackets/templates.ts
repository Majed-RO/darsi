import type { ItemTemplate } from "@/domain/item";

export const bracketsFirst = {
  id: "brackets-first",
  version: 1,
  level: 1,
  pattern: "several-operations",
  reviewed: true,
  kind: "number",
  ranges: { a: [2, 9], b: [2, 9], c: [2, 5] },
  generate: (random) => ({
    a: random.int(2, 9),
    b: random.int(2, 9),
    c: random.int(2, 5),
  }),
  derived: ({ a, b }) => ({ sum: a + b }),
  answerOf: ({ a, b, c }) => (a + b) * c,
  question: "ما ناتج `({a} + {b}) × {c}`؟",
  misconceptions: [
    {
      id: "ignored-brackets",
      answerOf: ({ a, b, c }) => a + b * c,
      message:
        "يبدو أنك ضربت أولًا. الأقواس تعني أن نحسب ما داخلها قبل أي عملية أخرى.",
    },
  ],
  hints: [
    "ماذا نحسب أولًا عندما تكون في العبارة أقواس؟",
    "احسب `{a} + {b}` أولًا، ثم اضرب الناتج.",
  ],
  solution: [
    "نحسب ما داخل القوسين: `{a} + {b} = {sum}`.",
    "ثم نضرب: `{sum} × {c} = {answer}`.",
  ],
} satisfies ItemTemplate<"a" | "b" | "c">;

const templates = [bracketsFirst];
export default templates;
