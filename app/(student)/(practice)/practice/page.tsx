import catalogJson from "@content/catalog.json";
import unitsJson from "@content/units.json";
import type { Metadata } from "next";
import { z } from "zod";

import { catalogSchema, unitBundleSchema } from "@/domain/content";
import { practiceSubjects } from "@/domain/practice-content";
import { ar } from "@/messages/ar";

import { DashCheck } from "./dash-check";
import { PracticeApp } from "./practice-app";
import { StorageCheck } from "./storage-check";

export const metadata: Metadata = { title: ar.practice.title };

// The content, checked when the page is built, so a broken build fails there
// and never on a phone. The page is static and the service worker keeps it,
// so the lessons it carries open offline (ADR 018).
const subjects = practiceSubjects(
  catalogSchema.parse(catalogJson),
  z.array(unitBundleSchema).parse(unitsJson),
);

// The practice app: a static page the service worker caches, so it opens
// offline. Until the practice screen replaces it, the storage line shows
// whether the phone's storage is protected.
export default function Practice() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <PracticeApp subjects={subjects} />
      <DashCheck />
      <StorageCheck />
    </main>
  );
}
