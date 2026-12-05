import { arSA } from "@clerk/localizations";

import { ar } from "@/messages/ar";

const t = ar.teacherSignIn;

/**
 * Clerk's Arabic translation, completed for our sign-in screen: the texts it
 * leaves in English, and a few we word differently. Clerk puts the name of
 * its application ("Darsi", in Latin letters) into some titles, so those use
 * our own Arabic texts instead.
 */
export const clerkLocalization = {
  ...arSA,
  formFieldLabel__emailAddress: t.emailLabel,
  formFieldInputPlaceholder__emailAddress: t.emailPlaceholder,
  formFieldInput__emailAddress_format: t.emailFormat,
  signIn: {
    ...arSA.signIn,
    start: {
      ...arSA.signIn?.start,
      title: t.title,
      titleCombined: t.title,
      subtitle: t.subtitle,
      subtitleCombined: t.subtitle,
    },
    emailCode: {
      ...arSA.signIn?.emailCode,
      subtitle: t.subtitle,
      resendButton: t.resendCode,
    },
  },
  unstable__errors: {
    ...arSA.unstable__errors,
    form_code_incorrect: t.errors.wrongCode,
    form_param_nil: t.errors.required,
    too_many_requests: t.errors.tooManyRequests,
  },
};
