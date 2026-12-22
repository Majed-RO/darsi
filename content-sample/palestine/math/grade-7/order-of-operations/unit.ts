import type { UnitFile } from "@/domain/content";

export default {
  title: "ترتيب العمليات",
  published: true,
  skills: [
    { id: "multiply", title: "ضرب عددين صغيرين", kind: "prerequisite" },
    {
      id: "without-brackets",
      title: "ترتيب العمليات دون أقواس",
      kind: "core",
      prerequisites: ["multiply"],
    },
    {
      id: "with-brackets",
      title: "ترتيب العمليات مع الأقواس",
      kind: "core",
      prerequisites: ["without-brackets"],
    },
  ],
  diagnostic: ["without-brackets", "with-brackets"],
} satisfies UnitFile;
