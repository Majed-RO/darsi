import { ClerkProvider } from "@clerk/nextjs";

import { TEACHER_HOME, TEACHER_SIGN_IN } from "@/server/auth/routes";

import { OfflineNotice } from "../offline-notice";
import { ReachableLinks } from "../reachable-links";
import { clerkLocalization } from "./clerk-localization";

// The teacher pages' layout, and the only place Clerk is loaded: the student
// pages and the practice app never download it (ADR 004). Without `dynamic`,
// the provider reads nothing from the request, so the pages around it can
// still be prerendered (cacheComponents). Its folder is a route group, so its
// route type is the root's.
export default function TeacherLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider
      localization={clerkLocalization}
      appearance={{
        elements: {
          // A code is read left to right, as in other Arabic apps: in a
          // right-to-left row, "123456" would fill the boxes from the right
          // and read as 654321.
          otpCodeFieldInputs: { direction: "ltr" },
          otpCodeFieldInputContainer: { direction: "ltr" },
        },
      }}
      signInUrl={TEACHER_SIGN_IN}
      signInFallbackRedirectUrl={TEACHER_HOME}
      afterSignOutUrl="/"
    >
      <OfflineNotice />
      <ReachableLinks />
      {children}
    </ClerkProvider>
  );
}
