import { clerkMiddleware } from "@clerk/nextjs/server";

import { TEACHER_SIGN_IN } from "@/server/auth/routes";

// Next.js runs this before each request it matches (Next.js 16's name for
// middleware). It only lets the teacher pages read Clerk's session; it decides
// nothing. Each teacher page and Server Action checks the teacher itself
// (server/auth), as Clerk advises, because a check by path here could drift
// from how Next.js routes a request.
//
// Only the teacher pages pass through Clerk: the student pages and the
// practice app, which the service worker caches, never load or contact it
// (ADR 004).
//
// signInUrl is passed on to auth() in the pages, so a signed-out visitor is
// sent to our sign-in page, not to Clerk's hosted one.
export default clerkMiddleware({ signInUrl: TEACHER_SIGN_IN });

export const config = {
  // `:path*` also matches /teacher itself.
  matcher: ["/teacher/:path*"],
};
