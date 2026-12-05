import type { Metadata } from "next";
import Link from "next/link";

import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

export const metadata: Metadata = { title: ar.notFound.title };

// Every address that doesn't exist, and every notFound() call, such as a
// class from another teacher's workspace. Next.js sends it with every page,
// so it stays a Server Component with nothing to load in the browser.
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">{ar.notFound.title}</h1>
      <p className="text-muted-foreground">{ar.notFound.body}</p>
      <div>
        <Button asChild variant="outline">
          <Link href="/">{ar.notFound.home}</Link>
        </Button>
      </div>
    </main>
  );
}
