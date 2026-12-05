import { SignOutButton as ClerkSignOutButton } from "@clerk/nextjs";

import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

/** Signs the teacher out of Clerk and returns to the home page. */
export function SignOutButton() {
  return (
    <ClerkSignOutButton redirectUrl="/">
      <Button variant="outline">{ar.teacher.signOut}</Button>
    </ClerkSignOutButton>
  );
}
