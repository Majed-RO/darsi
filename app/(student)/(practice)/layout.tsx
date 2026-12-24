import { env } from "@/env";

import { AppHeader } from "../app-header";
import { AnswerSync } from "./answer-sync";
import { CurrentStudent, StudentAccount } from "./current-student";
import { OfflineSetup } from "./offline-setup";
import { PracticeStatus } from "./practice-status";
import { StudentsCheck } from "./students-check";
import { UsableOnceOpen } from "./usable-once-open";

// The practice app's layout: the only part of Darsi that works offline. Its
// folder is a route group, so its route type is the root's.
export default function PracticeLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <OfflineSetup />
      <AnswerSync />
      <StudentsCheck />
      <UsableOnceOpen>
        <AppHeader
          hasContact={env.CONTACT_EMAIL !== undefined}
          account={<StudentAccount />}
        >
          {/* One row, unless the name or the sync's state is long. */}
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <CurrentStudent />
            <PracticeStatus />
          </div>
        </AppHeader>
      </UsableOnceOpen>
      {children}
    </>
  );
}
