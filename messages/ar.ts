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
    account: "الحساب:",
    signOut: "تسجيل الخروج",
    notAllowed: {
      title: "هذا الحساب غير مسموح له",
      body: "دَرْسي مفتوح لمعلّمين محدَّدين فقط، وهذا الحساب ليس منهم. سجّل الخروج، ثم ادخل بحساب آخر.",
    },
  },
  // Clerk's sign-in screen. Clerk brings its own Arabic translation; these are
  // the texts on our screen that it leaves in English or words differently.
  teacherSignIn: {
    title: "دخول المعلّمين",
    subtitle: "للمتابعة إلى دَرْسي",
    emailLabel: "البريد الإلكتروني",
    emailPlaceholder: "اكتب بريدك الإلكتروني",
    emailFormat: "مثال: name@example.com",
    resendCode: "لم يصلك الرمز؟ أعد الإرسال",
    errors: {
      wrongCode: "الرمز غير صحيح.",
      required: "هذا الحقل مطلوب.",
      tooManyRequests: "محاولات كثيرة. حاول مرة أخرى بعد قليل.",
    },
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
