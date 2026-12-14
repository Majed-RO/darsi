import type { MisconceptionsFile } from "@/domain/misconception-library";

// The subject's misconception library: each mistaken belief once, which the
// item templates of every grade and unit name.
export default [
  {
    id: "added-instead",
    title: "يجمع بدل أن يضرب",
    belief: "يجمع العددين بدل أن يضربهما، كأن الضرب جمعٌ لمرة واحدة.",
    review: ["multiply"],
    reviewed: true,
    source: "teaching",
  },
  {
    id: "left-to-right",
    title: "يحسب العمليات بترتيب كتابتها",
    belief: "يحسب العمليات بالترتيب الذي كُتبت به، فيجمع أو يطرح قبل أن يضرب.",
    reviewed: true,
    source: "teaching",
  },
  {
    id: "added-before-subtracting",
    title: "يجمع قبل أن يطرح",
    belief:
      "يظن أن الجمع يسبق الطرح، فيجمع بعد الضرب ثم يطرح الناتج، بدل أن يحسبهما بالترتيب من اليمين إلى اليسار.",
    reviewed: true,
    source: "teaching",
  },
  {
    id: "ignored-brackets",
    title: "يتجاهل الأقواس",
    belief:
      "يبدأ بالضرب دائمًا، حتى عندما تحيط الأقواس بعملية أخرى يجب أن تُحسب أولًا.",
    reviewed: true,
    source: "teaching",
  },
  // The negative numbers' demo, a draft unit.
  {
    id: "ignored-sign",
    title: "يتجاهل إشارة السالب",
    belief: "يتعامل مع العدد السالب كأنه موجب، فيجمع العددين.",
    reviewed: false,
    source: "teaching",
  },
  {
    id: "wrong-sign",
    title: "يخطئ في إشارة الناتج",
    belief: "يحسب بُعد الناتج عن الصفر صحيحًا، لكنه يعطيه إشارة خاطئة.",
    reviewed: false,
    source: "teaching",
  },
] satisfies MisconceptionsFile;
