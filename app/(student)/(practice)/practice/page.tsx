import type { Metadata } from "next";

import { ar } from "@/messages/ar";
import { NumberText } from "@/ui/number-text";

import { DashCheck } from "./dash-check";
import { StorageCheck } from "./storage-check";

export const metadata: Metadata = { title: ar.practice.title };

// -5 to 5.
const NUMBER_LINE = Array.from({ length: 11 }, (_, i) => i - 5);

// The practice app: a static page the service worker caches, so it opens
// offline. Until the practice screen exists, it shows a number line, which
// checks the font, the Arabic-Indic digits and the minus sign on a real phone,
// and whether the phone's storage is protected.
export default function Practice() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-bold">{ar.practice.title}</h1>
      <section aria-labelledby="number-line" className="flex flex-col gap-4">
        <h2 id="number-line" className="text-lg font-medium">
          {ar.practice.numberLine}
        </h2>
        {/* A number line runs left to right, with the negatives on the left,
            even in a right-to-left page. Each label still has its minus sign
            on the right (٥-), which NumberText takes care of. */}
        <div dir="ltr" className="relative">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-1.5 h-0.5 bg-foreground"
          />
          <ol className="relative flex justify-between">
            {NUMBER_LINE.map((n) => (
              <li key={n} className="flex w-6 flex-col items-center gap-1">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-0.5 bg-foreground"
                />
                <NumberText value={n} className="text-sm" />
              </li>
            ))}
          </ol>
        </div>
      </section>
      <DashCheck />
      <p className="text-muted-foreground">{ar.common.comingSoon}</p>
      <StorageCheck />
    </main>
  );
}
