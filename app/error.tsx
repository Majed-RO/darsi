"use client";

import { ErrorScreen } from "./error-screen";

// An unexpected failure in any page, shown inside the root layout (so in
// Arabic, right to left, with the app's font) instead of Next.js's default
// page. Error pages must be Client Components.
export default function ErrorPage({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorScreen retry={retry} />;
}
