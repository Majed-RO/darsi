import type { Metadata } from "next";

import { env } from "@/env";
import { ar } from "@/messages/ar";

import { OfflineNotice } from "../../offline-notice";
import { AppHeader } from "../app-header";
import { SignInFlow } from "./sign-in-flow";

export const metadata: Metadata = { title: ar.studentSignIn.title };

// Student sign-in: online only, never served from the offline cache. The
// page itself is static; the steps run in the browser, which reads the code
// after "#" and the phone's list of students, and asks the server through
// the page's Server Actions.
export default function StudentSignIn() {
  return (
    <>
      <AppHeader hasContact={env.CONTACT_EMAIL !== undefined} />
      <OfflineNotice />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
        <SignInFlow />
      </main>
    </>
  );
}
