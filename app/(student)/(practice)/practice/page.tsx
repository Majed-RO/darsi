import catalogJson from "@content/catalog.json";
import misconceptionsJson from "@content/misconceptions.json";
import unitsJson from "@content/units.json";
import type { Metadata } from "next";
import { z } from "zod";

import { catalogSchema, unitBundleSchema } from "@/domain/content";
import { misconceptionLibrariesSchema } from "@/domain/misconception-library";
import { practiceSubjects } from "@/domain/practice-content";
import { env } from "@/env";
import { ar } from "@/messages/ar";

import { appVersion } from "./app-version";
import { PracticeApp } from "./practice-app";

export const metadata: Metadata = { title: ar.practice.title };

// The content, checked when the page is built, so a broken build fails there
// and never on a phone. The page is static and the service worker keeps it,
// so the lessons it carries open offline (ADR 018).
const subjects = practiceSubjects(
  catalogSchema.parse(catalogJson),
  z.array(unitBundleSchema).parse(unitsJson),
  misconceptionLibrariesSchema.parse(misconceptionsJson),
);

// The units' content versions, inside them, cover their item templates too.
const version = appVersion(env.VERCEL_GIT_COMMIT_SHA, [
  catalogJson,
  unitsJson,
  misconceptionsJson,
]);

// The practice app: a static page the service worker caches, so it opens
// offline.
export default function Practice() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-6">
      <PracticeApp
        subjects={subjects}
        contactEmail={env.CONTACT_EMAIL}
        version={version}
      />
    </main>
  );
}
