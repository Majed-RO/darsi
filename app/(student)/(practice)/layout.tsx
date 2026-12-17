import { AnswerSync } from "./answer-sync";
import { CurrentStudent } from "./current-student";
import { OfflineSetup } from "./offline-setup";
import { PracticeStatus } from "./practice-status";
import { StudentsCheck } from "./students-check";

// The practice app's layout: the only part of Darsi that works offline. Its
// folder is a route group, so its route type is the root's.
export default function PracticeLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <OfflineSetup />
      <AnswerSync />
      <StudentsCheck />
      <header className="mx-auto flex w-full max-w-md flex-col gap-1 px-6 pt-4">
        <CurrentStudent />
        <PracticeStatus />
      </header>
      {children}
    </>
  );
}
