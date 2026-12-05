import { describe, expect, it } from "vitest";

import { clerkLocalization } from "./clerk-localization";

// Clerk falls back to English for any text its translation leaves out, and
// an update of @clerk/localizations could drop one. These are the texts on
// our sign-in path: the email step, the code step and their errors.
const signInPath = [
  "signIn.start.title",
  "signIn.start.titleCombined",
  "signIn.start.subtitle",
  "signIn.start.subtitleCombined",
  "signIn.emailCode.title",
  "signIn.emailCode.subtitle",
  "signIn.emailCode.formTitle",
  "signIn.emailCode.resendButton",
  "formFieldLabel__emailAddress",
  "formFieldInputPlaceholder__emailAddress",
  "formButtonPrimary",
  "backButton",
  "unstable__errors.form_identifier_not_found",
  "unstable__errors.form_param_format_invalid__email_address",
  "unstable__errors.form_code_incorrect",
  "unstable__errors.form_param_nil",
  "unstable__errors.too_many_requests",
];

function textAt(path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      clerkLocalization,
    );
}

describe("Clerk's sign-in screen", () => {
  it.each(signInPath)("has an Arabic text for %s", (path) => {
    expect(textAt(path)).toMatch(/[؀-ۿ]/);
  });

  it("names Darsi in Arabic, never by Clerk's application name", () => {
    for (const path of signInPath) {
      expect(String(textAt(path))).not.toContain("{{applicationName}}");
    }
  });
});
