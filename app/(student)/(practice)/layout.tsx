import { OfflineSetup } from "./offline-setup";

// The practice app's layout: the only part of Darsi that works offline. Its
// folder is a route group, so its route type is the root's.
export default function PracticeLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <OfflineSetup />
      {children}
    </>
  );
}
