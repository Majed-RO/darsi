// Test users of the Clerk development instance, created by e2e/global-setup.ts
// when they're missing. Clerk never emails an address with "+clerk_test", and
// its verification code is always 424242.

export const TEST_USERS = {
  /** On the test allowlist. */
  teacher: {
    email: "teacher-a+clerk_test@example.com",
    firstName: "Teacher A",
  },
  /** Also on the allowlist, for tests that need a second workspace. */
  secondTeacher: {
    email: "teacher-b+clerk_test@example.com",
    firstName: "Teacher B",
  },
  /** Can sign in to Clerk, but isn't on the allowlist. */
  outsider: { email: "outsider+clerk_test@example.com", firstName: "Outsider" },
} as const;

export const TEST_CODE = "424242";

/** The server's TEACHER_EMAILS during end-to-end tests (playwright.config.ts). */
export const TEST_ALLOWLIST = [
  TEST_USERS.teacher.email,
  TEST_USERS.secondTeacher.email,
].join(",");
