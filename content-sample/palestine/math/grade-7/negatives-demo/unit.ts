import type { UnitFile } from "@/domain/content";

// A draft, so production never builds it: it exists to show and test how
// negative numbers and subtraction are drawn, in previews and E2E runs.
export default {
  title: "عرض تجريبي: الأعداد السالبة",
  published: false,
  skills: [
    {
      id: "read-expressions",
      title: "قراءة عبارات فيها أعداد سالبة",
      kind: "core",
    },
  ],
} satisfies UnitFile;
