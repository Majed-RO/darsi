import type { ItemTemplate } from "@/domain/item";

export const multiplyTwo = {
  id: "multiply-two",
  version: 1,
  level: 1,
  pattern: "one-operation",
  reviewed: true,
  kind: "number",
  ranges: { a: [2, 9], b: [2, 9] },
  generate: (random) => ({ a: random.int(2, 9), b: random.int(2, 9) }),
  answerOf: ({ a, b }) => a * b,
  question: "ما ناتج `{a} × {b}`؟",
  misconceptions: [
    {
      id: "added-instead",
      answerOf: ({ a, b }) => a + b,
      message: "يبدو أنك جمعت العددين. الضرب جمعٌ متكرر، وليس جمعًا مرة واحدة.",
    },
  ],
  hints: [
    "الضرب جمعٌ متكرر للعدد نفسه.",
    "اجمع العدد `{a}` عدد `{b}` من المرات.",
  ],
  solution: [
    "الضرب `{a} × {b}` يعني أن نجمع `{a}` عدد `{b}` من المرات.",
    "إذن `{a} × {b} = {answer}`.",
  ],
} satisfies ItemTemplate<"a" | "b">;

const templates = [multiplyTwo];
export default templates;
