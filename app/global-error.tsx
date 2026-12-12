"use client";

import { ar } from "@/messages/ar";

import { ErrorScreen } from "./error-screen";
import { htmlClassName } from "./font";
import "./globals.css";

// A failure in the root layout itself. This page replaces the layout, so it
// brings its own document: Arabic, right to left, the app's font and styles,
// and a <title>, since an error page can't export metadata.
export default function GlobalError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="ar" dir="rtl" className={htmlClassName}>
      <body className="flex min-h-full flex-col">
        <title>{ar.error.title}</title>
        <ErrorScreen retry={retry} />
      </body>
    </html>
  );
}
