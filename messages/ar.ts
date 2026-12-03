// Every piece of UI text, in Arabic (ADR 010). Pages and components take their
// words from here; lint refuses text typed straight into JSX in app/ and ui/.
// Numbers are never written into these texts: they're shown with the number
// component (ADR 011).

export const ar = {
  app: {
    name: "دَرْسي",
    description: "تعلّم وتدرّب خطوةً بخطوة، حتى بلا إنترنت.",
  },
  common: {
    comingSoon: "هذه الصفحة قيد الإعداد.",
  },
  home: {
    studentEntrance: "دخول الطلاب",
    teacherEntrance: "دخول المعلّمين",
  },
  teacher: {
    title: "مساحة المعلّمين",
  },
  studentSignIn: {
    title: "دخول الطلاب",
  },
  practice: {
    title: "التدريب",
    numberLine: "خط الأعداد",
  },
} as const;
