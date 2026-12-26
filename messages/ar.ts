// Every piece of UI text, in Arabic (ADR 010). Pages and components take their
// words from here; lint refuses text typed straight into JSX in app/ and ui/.
// Numbers are never written into these texts: they're shown with the number
// component (ADR 011).

// A request that never reached the server, or whose answer never came back.
// Shared by the teacher forms and the student's sign-in.
const CONNECTION_LOST =
  "تعذّر الاتصال. تأكّد من اتصالك بالإنترنت وحاول مرة أخرى.";

export const ar = {
  app: {
    name: "دَرْسي",
    description: "تعلّم وتدرّب خطوةً بخطوة، حتى بلا إنترنت.",
  },
  common: {
    // Between two parts of one label: "الرياضيات، الصف السابع".
    separator: "، ",
    // Beside the spinner of a part of a page that waits for its data.
    loading: "جارٍ التحميل…",
    // Beside the spinner while a sign-in code or PIN is checked.
    checking: "جارٍ التحقق…",
    connectionLost: CONNECTION_LOST,
    // At the top of the pages that need the server, while the phone is offline.
    offline: "لا يوجد اتصال بالإنترنت. تعمل هذه الصفحة عند عودة الاتصال.",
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
    // The teacher's home: their classes, and a form for a new one.
    classes: {
      title: "صفوفي",
      empty: "لا توجد صفوف بعد. أنشئ صفك الأول من النموذج أدناه.",
      newClass: "صف جديد",
      nameLabel: "اسم الصف",
      namePlaceholder: "مثال: سابع أ",
      gradeLabel: "الصف الدراسي",
      gradePlaceholder: "اختر الصف الدراسي",
      create: "إنشاء الصف",
      errors: {
        name: "اكتب اسمًا قصيرًا للصف.",
        grade: "اختر الصف الدراسي.",
      },
    },
    // One class: its subjects, and a form to add one.
    class: {
      title: "الصف",
      back: "العودة إلى صفوفي",
      subjects: "المواد",
      noSubjects: "لم تُضَف أي مادة إلى هذا الصف بعد.",
      addSubject: "إضافة مادة",
      subjectLabel: "المادة",
      subjectPlaceholder: "اختر المادة",
      add: "إضافة المادة",
      allAdded: "أُضيفت إلى هذا الصف كل المواد المتاحة حاليًا.",
      unavailableSubject: "مادة لم تعد متاحة",
      errors: {
        "unknown-content": "اختر مادة من القائمة.",
        "already-added": "هذه المادة موجودة في الصف من قبل.",
      },
    },
    // The students section of a class page, and the form to add one.
    students: {
      title: "الطلاب",
      empty: "لا يوجد طلاب في هذا الصف بعد.",
      codesHint: "بجانب كل طالب رمز دخوله، إن ضاعت بطاقته.",
      addStudent: "إضافة طالب",
      nameLabel: "اسم الطالب",
      nameHint: "الاسم الأول فقط.",
      add: "إضافة الطالب",
      errors: {
        "name-empty": "اكتب اسم الطالب الأول.",
        "name-too-long": "الاسم طويل. اكتب الاسم الأول فقط.",
      },
      // The classmate's name goes between the two parts: "في هذا الصف طالب
      // اسمه «أحمد». أضف…".
      nameTaken: {
        before: "في هذا الصف طالب اسمه «",
        after:
          "». أضف إلى الاسم ما يميّزه، مثل الحرف الأول من اسم العائلة: «أحمد م».",
      },
    },
    // The slip the teacher hands to a new student, or after a PIN reset.
    slip: {
      title: "بطاقة دخول الطالب",
      code: "رمز الدخول",
      pin: "الرمز السري المؤقت",
      scan: "امسح هذا الرمز بكاميرا هاتف الطالب، أو افتح الرابط على هاتفه:",
      qrLabel: "رمز QR يفتح صفحة دخول الطالب",
      once: "لن يظهر هذا الرمز السري المؤقت مرة أخرى. سلّم البطاقة للطالب الآن، وسيختار رمزه السري الخاص عند أول دخول.",
      done: "تم",
    },
    // One student: their code, a PIN reset, and the way to delete them.
    student: {
      title: "الطالب",
      back: "العودة إلى الصف",
      code: "رمز الدخول",
      pinTitle: "الرمز السري",
      pinHint:
        "لا يعرف الرمز السري إلا الطالب. إن نسيه، أعطه رمزًا مؤقتًا جديدًا.",
      reset: "إعادة تعيين الرمز السري",
      resetConfirm:
        "سيدخل الطالب بالرمز المؤقت الجديد ثم يختار رمزًا سريًا جديدًا، ولن يعمل رمزه الحالي بعد الآن.",
      resetYes: "نعم، أعطه رمزًا مؤقتًا جديدًا",
      cancel: "إلغاء",
      deleteTitle: "حذف الطالب",
      deleteLink: "حذف الطالب وكل بياناته",
    },
    deleteStudent: {
      title: "حذف الطالب",
      student: "الطالب:",
      body: "سيُحذف الطالب وكل بياناته من دَرْسي، ومنها إجاباته وتقدّمه، ولا يمكن التراجع عن ذلك.",
      phone:
        "تُحذف بياناته من هاتفه أيضًا في المرة القادمة التي يُفتح فيها دَرْسي على ذلك الهاتف وهو متصل بالإنترنت.",
      confirm: "احذف الطالب نهائيًا",
      cancel: "إلغاء",
    },
  },
  // Grades as schools name them, from the first to the twelfth.
  grades: [
    "الصف الأول",
    "الصف الثاني",
    "الصف الثالث",
    "الصف الرابع",
    "الصف الخامس",
    "الصف السادس",
    "الصف السابع",
    "الصف الثامن",
    "الصف التاسع",
    "الصف العاشر",
    "الصف الحادي عشر",
    "الصف الثاني عشر",
  ],
  // Any address that doesn't exist, or belongs to another teacher: both get
  // the same page, so it never tells whether something exists.
  notFound: {
    title: "الصفحة غير موجودة",
    body: "لم نجد هذه الصفحة. ربما تغيّر رابطها، أو أنها ليست من صفحاتك.",
    home: "العودة إلى الصفحة الرئيسية",
  },
  // An unexpected failure while showing a page (app/error.tsx), or the whole
  // app (app/global-error.tsx). It never shows the error's details.
  error: {
    title: "حدث خطأ غير متوقع",
    body: "لم نتمكّن من عرض هذه الصفحة. حاول مرة أخرى، أو عُد إلى الصفحة الرئيسية.",
    retry: "حاول مرة أخرى",
    home: "العودة إلى الصفحة الرئيسية",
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
    // Any failure to reach the server: the sign-in pages need a connection.
    failed: CONNECTION_LOST,
    // An older version of Darsi, open in another tab or as the installed
    // app, keeps the phone's storage from being updated.
    blocked: "دَرْسي مفتوح في نافذة أخرى أو في التطبيق. أغلقه، ثم حاول مرة أخرى.",
    // Darsi's keypad for codes and PINs.
    keypad: {
      label: "لوحة الأرقام",
      delete: "احذف آخر رقم",
    },
    // The students who signed in on this phone before.
    students: {
      heading: "من أنت؟",
      hint: "اختر اسمك، ثم اكتب رمزك السري.",
      newCode: "الدخول برمز دخول جديد",
    },
    code: {
      heading: "اكتب رمز الدخول",
      hint: "تجده على بطاقة الدخول التي أعطاك إياها معلّمك.",
      label: "رمز الدخول",
      unknown: "لا يوجد طالب بهذا الرمز. تأكّد من الرمز واكتبه مرة أخرى.",
      back: "رجوع",
    },
    pin: {
      // Followed by the student's first name: "مرحبًا يا ليلى".
      greeting: "مرحبًا يا",
      // The page can't tell whether the student still has a temporary PIN:
      // the code's lookup says nothing about the account.
      hint: "اكتب رمزك السري. إن كانت هذه أول مرة تدخل فيها، أو أعطاك معلّمك بطاقة دخول جديدة، فاكتب الرمز السري المؤقت المكتوب على البطاقة.",
      label: "الرمز السري",
      notYou: "لست أنت؟",
      wrong: "الرمز السري غير صحيح.",
      // Tries left before the lockout, from the 3rd wrong PIN on.
      triesLeft: {
        one: "بقيت لك محاولة واحدة.",
        two: "بقيت لك محاولتان.",
      },
      // Followed by the minutes left, then their unit: "حاول مرة أخرى بعد ٥
      // دقائق.". Ones and twos are said in words.
      locked: "محاولات خاطئة كثيرة. حاول مرة أخرى بعد",
      minutes: {
        zero: "قليل.",
        one: "دقيقة واحدة.",
        two: "دقيقتين.",
        few: "دقائق.",
        many: "دقيقة.",
        other: "دقيقة.",
      },
    },
    // The first sign-in, or the first after a reset.
    choose: {
      heading: "اختر رمزًا سريًا خاصًا بك",
      hint: "تختار رمزك هذه المرة فقط، ولن تختاره من جديد في المرات القادمة. لكن احفظه جيدًا: ستكتبه كلّ مرة تدخل فيها دَرْسي. لا تخبر به أحدًا.",
      label: "الرمز السري الجديد",
      confirmHeading: "اكتب الرمز نفسه مرة أخرى",
      confirmLabel: "تأكيد الرمز السري",
      errors: {
        easy: "هذا الرمز سهل التخمين. اختر رمزًا آخر.",
        "same-as-temporary":
          "اختر رمزًا غير الرمز المؤقت الذي أعطاك إياه معلّمك.",
        mismatch: "الرمزان مختلفان. اختر رمزك من جديد.",
        "not-a-pin": "اكتب أربعة أرقام.",
      },
    },
    alreadyReplaced: {
      heading: "تمّ تغيير هذا الرمز المؤقت",
      body: "هذا الرمز السري المؤقت استُبدل من قبل. إذا لم تختر رمزًا سريًا جديدًا بنفسك، فأخبر معلّمك.",
      back: "اكتب رمزك السري",
    },
  },
  // The side menu, opened from the header of the student's pages. Its links
  // are named after the pages they open.
  menu: {
    title: "القائمة",
    open: "افتح القائمة",
    close: "أغلق القائمة",
  },
  practice: {
    title: "التدريب",
    // Who is practising, at the top of the practice app.
    student: {
      // In the side menu: one step for both, since signing out leads to the
      // phone's list of students.
      signOut: "تسجيل الخروج أو تبديل الطالب",
      signOutOffline: "تسجيل الخروج يحتاج إلى إنترنت.",
      nobody: "لم يدخل أحد على هذا الجهاز بعد.",
      // The phone's storage can't be read, so who is signed in isn't known.
      unreadable: "تعذّرت معرفة الطالب على هذا الجهاز.",
      signIn: "الدخول",
    },
    // The app lock, which asks for the student's PIN when Darsi is opened. It
    // greets them and answers a wrong PIN with the sign-in's own texts.
    lock: {
      hint: "اكتب رمزك السري لنتابع.",
      // From the 3rd wrong PIN on, and during a lockout.
      forgotten: "نسيت رمزك؟ اطلب من معلّمك بطاقة دخول جديدة.",
      switchStudent: "لست أنت؟ بدّل الطالب",
      switchOffline: "تبديل الطالب يحتاج إلى إنترنت.",
      // The phone's storage can't be read or written, so no PIN can be
      // checked on it. The second part is a link to the sign-in page.
      failed: {
        before: "تعذّر التحقّق من رمزك على هذا الجهاز.",
        signIn: "ادخل مرة أخرى",
      },
    },
    // The first screen: the student's subjects, from their class.
    subjects: {
      title: "مقرراتي الدراسية",
      // No subject yet, or none whose content this build has.
      none: "لا توجد مقررات دراسية متاحة حاليًا.",
      // The phone signed in before it was sent the student's subjects.
      signInAgain: "ادخل مرة أخرى لتظهر مقرراتك الدراسية.",
      signIn: "الدخول",
    },
    // The guide: why Darsi teaches the way it does, how to use it, and how to
    // get the most from it. Its title is also the text of every link to it.
    // Every text suits any student, so none has an imperative or an adjective
    // about the student; and each must stay true wherever Darsi changes: no
    // question has a time limit, and no student is shown others' results.
    guide: {
      title: "كيف نتعلّم في دَرْسي؟",
      ideas: {
        title: "أفكار نتعلّم بها",
        items: [
          {
            title: "نبدأ مما تعلّمته",
            text: "كثير من المهارات تحتاج إلى مهارات قبلها. نبدأ بمعرفة ما تعلّمته منها، ثم نتعلّم معًا خطوةً بخطوة.",
          },
          {
            title: "الخطأ جزء من التعلّم",
            text: "إذا أخطأت في التدريب، فلك محاولة ثانية. وعند الحاجة، نقدّم لك تلميحات تساعدك على التفكير والوصول إلى الإجابة بنفسك.",
          },
          {
            title: "الفهم أهم من السرعة",
            text: "لك كل الوقت للتفكير. لا وقت محدد للإجابة، ولا نقارن نتائجك بنتائج زملائك.",
          },
          {
            title: "نتقن المهارة بالتدريب",
            text: "يساعدك الدرس على الفهم، ويساعدك التدريب على الإتقان. عندما يمكنك حلّ الأسئلة الصعبة بنفسك، أكثر من مرة، نعرف أنك أتقنت المهارة.",
          },
          {
            title: "معلّمك يبقى معلّمك",
            text: "يساعدك دَرْسي على التعلّم والتدرّب، ويبقى معلّمك من يوجّهك ويساندك.",
          },
        ],
      },
      use: {
        title: "كيف نستخدم دَرْسي؟",
        items: [
          {
            title: "نقطة البداية",
            text: "نطرح عليك أسئلة قصيرة لنعرف من أين نبدأ. لا توجد علامة، ولا بأس بإجابة «لا أعرف بعد». يمكنك التوقف في أي وقت، والمتابعة لاحقًا من حيث توقفت.",
          },
          {
            title: "الدرس ثم التدريب",
            text: "لكل مهارة درس قصير، ثم جولات من الأسئلة. وبعد محاولتين خاطئتين تظهر طريقة الحل خطوةً بخطوة. وقد تتغيّر صعوبة الأسئلة بحسب إجاباتك.",
          },
          {
            title: "دون إنترنت أيضًا",
            text: "تُحفظ إجاباتك على هذا الجهاز حتى دون إنترنت، وتُرسل عند عودة الاتصال.",
          },
        ],
      },
      more: {
        title: "كيف نستفيد أكثر؟",
        items: [
          {
            title: "نفكّر قبل التلميح",
            text: "لنفكّر في السؤال أولًا. وإن احتجنا إلى مساعدة، فالتلميح موجود.",
          },
          {
            title: "ورقة وقلم",
            text: "كتابة الخطوات أو رسم المسألة على ورقة تساعد على التفكير.",
          },
          {
            title: "جولات قصيرة",
            text: "لنتدرّب قليلًا كل يوم، ثم نعود إلى ما تعلّمناه لنتذكّره.",
          },
          {
            title: "نعود إلى ما سبق",
            text: "العودة إلى مهارة سابقة خطوة مفيدة، فكثير من المهارات يُبنى على ما قبله.",
          },
        ],
      },
    },
    // A unit's diagnostic, "the starting point" for a student: it's never
    // called a test, and nothing in it says a student is missing something.
    startingPoint: {
      title: "نقطة البداية",
      // Before the first question, when a student opens a subject.
      welcome: {
        title: "أهلًا بك يا {name}",
        lines: [
          "نكتشف أولًا ما تعلّمته من قبل، لنبدأ من المكان المناسب لك.",
          "لكل مهارة درس قصير وتدريب، فيه تلميحات عند الحاجة ومحاولة ثانية بعد الخطأ.",
          "يعمل التدريب حتى دون إنترنت، وتُحفظ إجاباتك على هذا الجهاز.",
        ],
        // After the title above: "نقطة البداية أسئلة قصيرة، …".
        about:
          "أسئلة قصيرة، وليست امتحانًا، وليس مطلوبًا معرفة كل الإجابات. يمكنك التوقف في أي وقت، والمتابعة لاحقًا من حيث توقفت.",
        begin: "لنبدأ",
        browse: "تصفّح الدروس أولًا",
      },
      // The card on the subject's screen, until the last question.
      card: {
        begun: "تابع نقطة البداية",
        about: "أسئلة قصيرة، وليست امتحانًا.",
      },
      // "السؤال ٣": how many there are isn't known before the end.
      question: "السؤال",
      // Not "check": nothing says whether an answer was right.
      next: "التالي",
      didntKnow: "لا أعرف بعد",
      result: {
        thanks: "شكرًا! عرفنا الآن من أين نبدأ.",
        // Before the skills' names: one, or several.
        passed: {
          one: "أصبت في كل أسئلة هذه المهارة:",
          several: "أصبت في كل أسئلة هذه المهارات:",
        },
        // The skill's title goes between the two: "لنبدأ بـ«جمع عددين»".
        start: { before: "لنبدأ بـ«", after: "»" },
        // Every skill is known, so there's none to start with.
        allRight: "شكرًا! أصبت في كل الأسئلة. يمكنك التدرّب على أي مهارة.",
        lessons: "تصفّح الدروس",
      },
    },
    // Installing Darsi: a page of the side menu, and a tip at the end of the
    // starting point.
    install: {
      title: "تثبيت التطبيق",
      // The phone decides whether a new app's icon goes on the home screen or
      // only in its list of apps, so no text promises the home screen.
      about: "بعد التثبيت، تجد أيقونة دَرْسي بين تطبيقات جهازك.",
      // Where the browser offers to install it.
      button: "تثبيت دَرْسي",
      // The student agreed: the phone is adding the icon, or has added it.
      accepted: "ستجد أيقونة دَرْسي بين تطبيقات جهازك بعد لحظات.",
      toHomeScreen:
        "إذا لم تظهر على الشاشة الرئيسية، فافتح قائمة التطبيقات، واضغط مطوّلًا على أيقونة دَرْسي، ثم اسحبها إلى الشاشة الرئيسية.",
      installed: "دَرْسي مثبّت على هذا الجهاز.",
      onComputer: "افتح دَرْسي على هاتفك لتثبيته عليه.",
      // Where it doesn't: the steps, by the kind of phone. The names between
      // « » are the ones browsers give it in their menus, with the English one
      // for a phone set to English.
      steps: {
        android:
          "لفتح دَرْسي بلمسة واحدة، افتح قائمة المتصفح ⋮ واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». قد يظهر الخيار باسم «التثبيت وإنشاء اختصار» (Install and create shortcut).",
        ios: "لفتح دَرْسي بلمسة واحدة، افتح الصفحة في سفاري، واضغط زر المشاركة، ثم اختر «إضافة إلى الشاشة الرئيسية».",
      },
      // Under the button or the steps.
      online:
        "افتح دَرْسي وأنت متصل بالإنترنت أول مرة، حتى يتمكن من حفظ محتوى التدريب على جهازك.",
    },
    about: {
      title: "عن دَرْسي",
      lines: [
        "دَرْسي مكان لتعلّم الدروس والتدرّب عليها بالعربية، خطوةً بخطوة.",
        "نبدأ مما تعلّمته من قبل، ثم نتدرّب على كل مهارة، مع تلميحات تساعدك على التفكير.",
        "يعمل التدريب حتى دون إنترنت، وتُرسل إجاباتك عند عودة الاتصال.",
        "دَرْسي يساند مدرستك ومعلّمك، ولا يحلّ محلهما، ولا يعطي علامات مدرسية.",
      ],
      // Before the version's code: "الإصدار: 5b22746-1ef5f65".
      version: "الإصدار:",
    },
    contact: {
      title: "تواصل معنا",
      about: "لديك سؤال أو اقتراح، أو واجهت مشكلة في دَرْسي؟ اكتب إلينا:",
      // Nobody at Darsi needs it, and an email isn't the place for it.
      pin: "لا تكتب رمزك السري في الرسالة. وإذا نسيته، فأخبر معلّمك.",
    },
    // A subject: its units, each with its skills in order.
    subject: {
      noLessons: "لا توجد دروس في هذا المقرر بعد.",
      // A skill from an earlier grade that the unit builds on.
      earlierGrade: "من صف سابق",
      // A unit not published yet, shown only outside production.
      draft: "مسودة",
      // "المهارات المتقنة: ٤", once there is one.
      mastered: "المهارات المتقنة:",
    },
    // A skill's state (domain/mastery.ts), shown as an icon that explains
    // itself on a tap. Only practice makes a skill "متقنة": one passed in the
    // starting point, or assumed from it, says so in other words.
    skillState: {
      "not-started": {
        title: "لم نبدأ بها بعد",
        text: "لم نتدرّب على هذه المهارة بعد.",
      },
      practising: {
        title: "قيد التدريب",
        text: "بدأت التدريب على هذه المهارة. لنواصل التدريب حتى الإتقان.",
      },
      mastered: {
        title: "أتقنتها",
        text: "أتقنت هذه المهارة من خلال التدريب.",
      },
      passed: {
        title: "أصبت فيها في نقطة البداية",
        text: "أصبت في كل أسئلة هذه المهارة في نقطة البداية.",
      },
      assumed: {
        title: "يمكن تخطّيها الآن",
        text: "يبدو أنك تعلّمت هذه المهارة من قبل، لأنك أصبت في أسئلة مهارة تُبنى عليها. ويمكنك التدرّب عليها في أي وقت.",
      },
    },
    // Under a state's explanation in a skill's row: the icon only explains,
    // and without this a student may think it's all the skill has.
    openLesson: "لفتح الدرس والتدرّب، اضغط على عنوان المهارة.",
    // What the icons mean, and the mastery rule in full: "… عن ٤ من آخر ٥
    // من أصعب أسئلتها، …".
    icons: {
      title: "ماذا تعني الرموز؟",
      rule: {
        before: "تصبح المهارة متقنة عند الإجابة الصحيحة عن",
        ofLast: "من آخر",
        after: "من أصعب أسئلتها، من المحاولة الأولى ودون تلميح.",
      },
    },
    // The one thing to do next in a unit, and why (domain/learning-path.ts).
    // Each reason must be true whenever its rule applies: a skill may come
    // next because those before it are only assumed, so none says "mastered".
    nextStep: {
      continue: "لنكمل من حيث توقفت",
      next: "الخطوة التالية",
      reason: {
        "starting-point": "اخترناها بحسب إجاباتك في نقطة البداية.",
        again: "لنتدرّب عليها من جديد.",
        new: "مهارة لم نتدرّب عليها بعد.",
        // The later skill's title goes between the two.
        needed: { before: "تحتاج إليها مهارة «", after: "»." },
      },
      // Every skill of the unit is known, one way or another.
      allKnown:
        "أحسنت! وصلت إلى آخر مهارات هذه الوحدة. يمكنك التدرّب على أي مهارة.",
    },
    // The review of a skill, a week after it was mastered, or passed in the
    // starting point, so no text here says "mastered". An invitation, never a
    // warning: it waits as long as the student likes.
    review: {
      // The skill's title goes between the two parts.
      due: { before: "حان وقت مراجعة «", after: "»: سؤالان فقط." },
      // One of the two was answered before.
      oneLeft: { before: "بقي سؤال واحد من مراجعة «", after: "»." },
      title: "مراجعة",
      ended: "انتهت المراجعة",
      // How it went (domain/mastery.ts, reviewResult). The last is a fact,
      // with no blame: the skill's icon changes too.
      result: {
        clean: "أحسنت يا {name}! أصبت من المحاولة الأولى.",
        known: "كل مراجعة تساعدنا على تذكّر ما تعلّمناه يا {name}.",
        practise: {
          before: "مهارة «",
          after: "» الآن قيد التدريب. لنواصل التدرّب عليها.",
        },
      },
    },
    // On a lesson, when it builds on a skill the student doesn't know yet:
    // advice, never a lock. The earlier skill's title goes between the two.
    startWith: {
      before: "تُبنى هذه المهارة على مهارة «",
      after: "». من الأفضل أن نبدأ بها.",
      go: "انتقل إليها",
    },
    lesson: {
      objective: "هدف الدرس:",
      check: "تحقّق من فهمك",
      showAnswer: "أظهر الإجابة",
    },
    // A number line drawn under a question, a hint, a misconception message
    // or a step of a worked solution, as screen readers describe it
    // (ui/number-line.tsx): "خط الأعداد من سالب ١٠ إلى ١٠، بين كل علامتين
    // ٢. نقطة عند ٤. نقطة دون رقم. سهم من ٤ إلى سالب ٣، طوله ٧ وحدات."
    numberLine: {
      line: "خط الأعداد من",
      to: "إلى",
      // Only when the ticks aren't 1 apart.
      step: "بين كل علامتين",
      point: "نقطة عند",
      // A point whose number the student is asked to find.
      hiddenPoint: "نقطة دون رقم",
      arc: "قوس من",
      arrow: "سهم من",
      length: "طوله",
      // An arc's length, drawn above it and said after "طوله", as the school
      // books label their arcs: one text per plural form (messages/plural.ts).
      // The few, many and other forms follow the number: "٧ وحدات", "١١
      // وحدةً". An arc is never 0 long.
      units: {
        zero: "وحدة",
        one: "وحدة واحدة",
        two: "وحدتان",
        few: "وحدات",
        many: "وحدةً",
        other: "وحدة",
      },
      // How a negative number is said: "سالب ٤".
      minus: "سالب",
    },
    // Darsi's keypad for a number answer.
    keypad: {
      answer: "إجابتك",
      // In the field, until something is typed.
      empty: "اكتب إجابتك",
      label: "لوحة الأرقام",
      // The key that makes the number negative, and back.
      minus: "سالب",
      delete: "احذف آخر رقم",
    },
    // A round of practice questions on one skill.
    round: {
      start: "ابدأ التدريب",
      // "السؤال ٢ من ٥".
      question: "السؤال",
      of: "من",
      // The buttons of a choice, comparison or true/false question.
      options: "اختر إجابتك",
      true: "صح",
      false: "خطأ",
      check: "تحقّق",
      // Feedback praises the effort and the method, and changes from one
      // question to the next (messages/in-turn.ts), so it stays worth
      // reading. Without vowel marks, "أحسنت" and "نجحت" suit any student.
      // One text of each list, and each line of the summary, calls the
      // student by name ({name}, messages/with-name.ts); in every message,
      // the name would soon read as mechanical. Since Darsi doesn't know
      // a student's gender, a text with the name has no adjective about the
      // student and no imperative: "رائع يا تميم" would need "رائعة يا سارة",
      // and "حاول يا سارة" sounds wrong.
      right: {
        firstTry: [
          "أحسنت يا {name}! إجابة صحيحة.",
          "ممتاز! أصبت من المحاولة الأولى.",
          "رائع! هذه هي الإجابة الصحيحة.",
          "إجابة صحيحة، خطوة موفّقة!",
        ],
        secondTry: [
          "أحسنت! نجحت هذه المرة.",
          "رائع! صحّحت إجابتك بنفسك يا {name}.",
          "هكذا تمامًا! المحاولة الثانية كانت صحيحة.",
        ],
      },
      tryAgain: [
        "ليست صحيحة هذه المرة. لنفكّر فيها من جديد.",
        "لا بأس، لنحاول مرة أخرى.",
        "لا بأس يا {name}، المحاولة الثانية فرصة جديدة.",
      ],
      wrong: "لا بأس، نتعلّم من الأخطاء. الإجابة الصحيحة هي:",
      // Two hints, on request, one at a time: "تلميح ١:", then its text.
      hint: {
        ask: "اطلب تلميحًا",
        another: "تلميح آخر",
        label: "تلميح",
        afterNumber: ":",
      },
      // The worked solution, after a second wrong answer.
      solution: "طريقة الحل:",
      // A second explanation of the skill, after a question at the easiest
      // level ends wrong; it opens in place.
      anotherWay: "جرّب طريقة أخرى",
      // When the same mistake repeats: a suggestion, never an order. The
      // earlier skill's title goes between the two parts: "يبدو أن مراجعة
      // «ضرب عددين صغيرين» ستساعدك."
      suggestReview: {
        before: "يبدو أن مراجعة «",
        after: "» ستساعدك.",
        go: "انتقل إلى المراجعة",
      },
      // The way back to the skill a suggested review came from: "العودة إلى
      // «ترتيب العمليات دون أقواس»".
      backTo: {
        before: "العودة إلى «",
        after: "»",
      },
      next: "السؤال التالي",
      finish: "النتيجة",
      saveFailed: "تعذّر حفظ إجابتك على هذا الجهاز.",
      retrySave: "حاول الحفظ مرة أخرى",
      summary: {
        title: "انتهت الجولة",
        // "الإجابات الصحيحة من المحاولة الأولى: ٣ من ٥".
        firstTry: "الإجابات الصحيحة من المحاولة الأولى:",
        // How the round went (domain/practice-round.ts, roundVerdict).
        verdict: {
          all: "جولة رائعة يا {name}! كل إجاباتك صحيحة من المحاولة الأولى.",
          most: "أداء جيد يا {name}! هيا نواصل التعلّم في جولة أخرى.",
          few: "كل جولة فرصة جديدة للتعلّم يا {name}. لنجرّب جولة أخرى!",
        },
        // Instead of the line above, when the round made the skill mastered.
        // The skill's title goes between the two.
        mastered: {
          before: "أحسنت يا {name}! أصبحت مهارة «",
          after: "» متقنة.",
        },
        again: "جولة أخرى",
        backToLesson: "العودة إلى الدرس",
      },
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
  // The template review page, served only in development (ADR 007).
  dev: {
    templates: {
      title: "مراجعة القوالب",
      devOnly: "صفحة للتطوير فقط، لا تظهر في أي نسخة منشورة.",
      seeds: "الأمثلة من البذرة",
      otherExamples: "أمثلة أخرى",
      // The table of contents at the top, and the way back to it.
      contents: "المحتويات",
      toContents: "العودة إلى المحتويات",
      // How many templates a skill has, and how many the build would refuse.
      templateCount: "القوالب:",
      refusedCount: "سيُرفض منها:",
      // The links inside a skill's section, and between skills.
      inThisSkill: "في هذه المهارة:",
      previousSkill: "المهارة السابقة:",
      nextSkill: "المهارة التالية:",
      lesson: "الدرس",
      // The skill's second explanation (another-way.md).
      anotherWay: "الشرح بطريقة أخرى",
      level: "المستوى",
      reviewed: "مُراجَع",
      notReviewed: "لم يُراجَع",
      example: "مثال، البذرة",
      question: "السؤال:",
      options: "الخيارات:",
      correct: "(الصحيح)",
      answer: "الإجابة الصحيحة:",
      misconceptions: "أخطاء متوقعة",
      wrongAnswer: "الإجابة:",
      // A template's misconceptions whose message no student sees on this
      // example, each with the reason.
      notShown: "أخطاء متوقعة لا تظهر رسالتها في هذا المثال:",
      notShownBecause: {
        rightAnswer: "إجابتها هي الإجابة الصحيحة هنا.",
        shared: "يعطيها أيضًا:",
      },
      suggestsReview: "مراجعة مقترحة:",
      library: "مكتبة الأخطاء الشائعة",
      belief: "الفكرة الخاطئة:",
      source: {
        teaching: "من الخبرة التعليمية",
        observed: "لوحظ في درسي",
      },
      retired: "لم يعد يُستخدم",
      // The exercise pattern library, and the pattern a template follows.
      patterns: {
        library: "مكتبة أنماط الأسئلة",
        pattern: "النمط:",
        // Before the build's own reasons, in English like its messages.
        refused: "سيُرفض عند بناء المحتوى، ولا يُحسب هنا:",
        purposes: "أغراض الأسئلة:",
        purpose: {
          direct: "مباشر",
          application: "تطبيق",
          reasoning: "تفكير",
          "problem-solving": "حل مسائل",
        },
        // A skill whose hardest questions only apply a rule.
        directOnlyTop: "أسئلة المستوى الأعلى كلها مباشرة.",
        source: { book: "من كتاب", own: "من درسي" },
        skills: "المهارات:",
        notWritten: "لم تُكتب بعد",
        levels: "المستويات:",
        askedInBook: "إجابته في الكتاب:",
        askedInDarsi: "إجابته في درسي:",
        notAsked: "لا يمكن طرحه بعد",
        format: {
          number: "عدد",
          compare: "مقارنة",
          "true-false": "صح أو خطأ",
          choice: "اختيار من متعدد",
          "fill-in": "إكمال جملة",
          "open-answer": "إجابة مفتوحة",
          "ordered-list": "ترتيب قائمة",
          "several-parts": "سؤال من عدة فروع",
          drawing: "رسم أو تعليم على رسم",
          explanation: "تفسير مكتوب",
        },
        misconceptions: "الأخطاء المتوقعة:",
        varies: "ما يتغيّر:",
        stays: "ما يبقى ثابتًا:",
        avoid: "ما نتجنّبه:",
        place: "مكانه:",
        lesson: "الدرس",
        // Short for "page", before one page's number or several.
        pages: "ص",
        templates: "القوالب:",
        noTemplates: "لا قوالب له بعد",
      },
      hints: "التلميحات",
      solution: "الحل",
      true: "صح",
      false: "خطأ",
      broken: "لا يعمل هذا المثال:",
    },
  },
} as const;
