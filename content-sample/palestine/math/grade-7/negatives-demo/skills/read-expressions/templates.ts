import type { ItemTemplate } from "@/domain/item";

// A demo of a multiple-choice template with negative numbers. The unit is a
// draft, so production never shows it.
export const addNegative = {
  id: "add-negative",
  version: 1,
  level: 1,
  pattern: "choose-the-sum",
  reviewed: false,
  kind: "choice",
  ranges: { a: [1, 9], b: [-9, -1] },
  generate: (random) => {
    const a = random.int(1, 9);
    // Never -a, which would make the sum 0 and two options read the same.
    const b = random.pick(
      [-9, -8, -7, -6, -5, -4, -3, -2, -1].filter((n) => n !== -a),
    );
    return { a, b };
  },
  derived: ({ a, b }) => ({
    sum: a + b,
    size: -b,
    sizes: a - b,
    opposite: -(a + b),
  }),
  // Sentences, so the demo also shows words and expressions together in an
  // answer's button.
  options: [
    "نطرح `{size}` من `{a}`، فالناتج `{a} - {size} = {sum}`.",
    "نجمع `{a}` و`{size}`، فالناتج `{a} + {size} = {sizes}`.",
    "نطرح `{a}` من `{size}`، فالناتج `{size} - {a} = {opposite}`.",
  ],
  answerOf: () => 0,
  question: "ما ناتج `{a} + {b}`؟",
  misconceptions: [
    {
      id: "ignored-sign",
      answerOf: () => 1,
      message: "يبدو أنك جمعت العددين دون أن تنتبه إلى أن `{b}` سالب.",
    },
    {
      id: "wrong-sign",
      answerOf: () => 2,
      message: "انتبه إلى إشارة الناتج: أي العددين أبعد عن الصفر؟",
    },
  ],
  hints: [
    "العدد `{b}` سالب، فإضافته تشبه الطرح.",
    {
      text: "على خط الأعداد: ابدأ من `{a}`، وتحرّك إلى اليسار نحو الأعداد السالبة.",
      numberLine: { from: -10, to: 10, step: 2, points: [{ at: "a" }] },
    },
  ],
  solution: [
    "إضافة عدد سالب مثل طرح العدد المقابل له: `{a} + {b} = {a} - {size}`.",
    {
      text: "`{a} - {size} = {sum}`",
      numberLine: {
        from: -10,
        to: 10,
        step: 2,
        points: [{ at: "a" }, { at: "sum" }],
        arcs: [{ from: "a", to: "sum", arrow: true }],
      },
    },
  ],
} satisfies ItemTemplate<"a" | "b">;

const templates = [addNegative];
export default templates;
