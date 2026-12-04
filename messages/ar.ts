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
    // Temporary, until the practice screen: whether the browser keeps this
    // phone's data, for checking on a real phone without developer tools.
    storageCheck: {
      label: "تخزين هذا الجهاز:",
      persistent: "محميّ",
      "may-be-cleared": "قد يمسحه المتصفح",
      unsupported: "غير معروف",
    },
  },
  // The sync state line at the top of the practice app.
  sync: {
    offline: "لا يوجد اتصال بالإنترنت",
    allSent: "تمّ إرسال كل الإجابات",
    // One text per plural form (messages/plural.ts). The few, many and other
    // forms follow the number: "٣ إجابات…", "١١ إجابةً…", "١٠٠ إجابة…".
    waiting: {
      zero: "لا توجد إجابات بانتظار الإرسال",
      one: "إجابة واحدة بانتظار الإرسال",
      two: "إجابتان بانتظار الإرسال",
      few: "إجابات بانتظار الإرسال",
      many: "إجابةً بانتظار الإرسال",
      other: "إجابة بانتظار الإرسال",
    },
  },
} as const;
