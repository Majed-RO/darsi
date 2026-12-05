// Runs once before the end-to-end tests. Gets a Clerk testing token, which
// lets the tests through Clerk's bot protection, and makes sure the test
// users exist in Clerk's development instance (sign-up is invite-only, so the
// tests can't sign up themselves).
import { clerkSetup } from "@clerk/testing/playwright";

import { TEST_USERS } from "./helpers/teachers.ts";

const CLERK_API = "https://api.clerk.com/v1";

async function ensureUser(
  secretKey: string,
  { email, firstName }: { email: string; firstName: string },
): Promise<void> {
  const headers = {
    Authorization: `Bearer ${secretKey}`,
    "Content-Type": "application/json",
  };
  const exists = async () => {
    const found = await fetch(
      `${CLERK_API}/users?email_address=${encodeURIComponent(email)}`,
      { headers },
    );
    if (!found.ok) {
      throw new Error(`Looking up ${email} in Clerk failed: ${found.status}`);
    }
    return ((await found.json()) as unknown[]).length > 0;
  };
  if (await exists()) return;

  // Users created through Clerk's API have a verified email.
  const created = await fetch(`${CLERK_API}/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      email_address: [email],
      first_name: firstName,
      skip_password_requirement: true,
    }),
  });
  // Another run (CI on another pull request) may have created the same user
  // a moment ago; Clerk then refuses the second one, and there's nothing to do.
  if (!created.ok && !(await exists())) {
    throw new Error(
      `Creating ${email} in Clerk failed: ${created.status} ${await created.text()}`,
    );
  }
}

export default async function globalSetup(): Promise<void> {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  // Never create test users in a production instance.
  if (!secretKey.startsWith("sk_test_")) {
    throw new Error(
      "End-to-end tests need the secret key of Clerk's development instance (sk_test_…) in CLERK_SECRET_KEY.",
    );
  }
  await clerkSetup();
  for (const user of Object.values(TEST_USERS)) {
    await ensureUser(secretKey, user);
  }
}
