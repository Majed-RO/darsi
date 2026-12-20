import type { PatternsFile } from "@/domain/exercise-pattern";

// The subject's exercise pattern library: each kind of question once, which
// the item templates of every grade and unit name. The sample follows no
// book, so every pattern is Darsi's own.
export default [
  {
    id: "one-operation",
    skills: ["multiply"],
    archetype: "يُعطى عددان بينهما عملية واحدة، ويُطلب الناتج.",
    purpose: "direct",
    levels: [1],
    answer: { darsi: ["number"] },
    misconceptions: ["added-instead"],
    variation: {
      varies: "العددان.",
      stays: "عملية واحدة على عددين.",
    },
    source: "own",
    reviewed: true,
  },
  {
    id: "several-operations",
    skills: ["without-brackets", "with-brackets"],
    archetype: "تُعطى عبارة فيها أكثر من عملية، بأقواس أو دونها، ويُطلب ناتجها.",
    purpose: "direct",
    levels: [1, 2],
    answer: { darsi: ["number"] },
    misconceptions: [
      "left-to-right",
      "added-instead",
      "added-before-subtracting",
      "ignored-brackets",
    ],
    variation: {
      varies: "الأعداد، والعمليات، ومكان الأقواس.",
      stays: "يختلف الناتج إذا حُسبت العمليات بترتيب خاطئ.",
      avoid: "أقواس يمكن حذفها دون أن يتغيّر الناتج.",
    },
    source: "own",
    reviewed: true,
  },
  // The negative numbers' demo, a draft unit.
  {
    id: "choose-the-sum",
    skills: ["read-expressions"],
    archetype: "يُعطى عدد موجب وعدد سالب، ويُطلب اختيار ناتج جمعهما.",
    purpose: "direct",
    levels: [1],
    answer: { darsi: ["choice"] },
    misconceptions: ["ignored-sign", "wrong-sign"],
    variation: {
      varies: "العددان.",
      stays: "كل خيار خاطئ يأتي من خطأ متوقع.",
      avoid: "عددان ناتج جمعهما صفر، لأن خيارين يصبحان متشابهين.",
    },
    source: "own",
    reviewed: false,
  },
] satisfies PatternsFile;
