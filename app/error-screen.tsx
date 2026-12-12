"use client";

import Link from "next/link";

import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

const text = ar.error;

/**
 * What app/error.tsx and app/global-error.tsx show: what happened, "try
 * again" (Next.js's retry, which loads the page's data again), and the way
 * home. The error's details are never shown: in production they're only an
 * identifier, and in development the browser's console has them.
 */
export function ErrorScreen({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{text.title}</h1>
      <p className="text-muted-foreground">{text.body}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => retry()}>
          {text.retry}
        </Button>
        <Button asChild variant="outline">
          {/* Next.js clears the error when the router leaves the page. */}
          <Link href="/">{text.home}</Link>
        </Button>
      </div>
    </main>
  );
}
