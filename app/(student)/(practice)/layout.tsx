import { OfflineSetup } from "./offline-setup";
import { PracticeStatus } from "./practice-status";

// The practice app's layout: the only part of Darsi that works offline. Its
// folder is a route group, so its route type is the root's.
export default function PracticeLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <OfflineSetup />
      <header className="mx-auto w-full max-w-md px-6 pt-4">
        <PracticeStatus />
      </header>
      {children}
    </>
  );
}
