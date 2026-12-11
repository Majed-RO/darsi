import type { ItemTemplate } from "@/domain/item";

// A demo of a multiple-choice template with negative numbers. The unit is a
// draft, so production never shows it.
export const addNegative = {
  id: "add-negative",
  version: 1,
  level: 1,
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
  options: ["`{sum}`", "`{sizes}`", "`{opposite}`"],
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
    "على خط الأعداد: ابدأ من `{a}`، وتحرّك نحو الأعداد السالبة.",
  ],
  solution: [
    "إضافة عدد سالب مثل طرح العدد المقابل له: `{a} + {b} = {a} - {size}`.",
    "`{a} - {size} = {sum}`",
  ],
} satisfies ItemTemplate<"a" | "b">;

const templates = [addNegative];
export default templates;
