// Builds the service worker after `next build` (ADR 013): `serwist build`
// bundles client/service-worker/sw.ts into public/sw.js, together with the
// list of files to keep on the phone, read from the finished build. Running
// after the build, instead of inside it, keeps Serwist out of Next.js's
// rendering, so it works with Turbopack and cacheComponents.
import { readFileSync } from "node:fs";
import path from "node:path";

import { serwist, type SerwistOptions } from "@serwist/next/config";

import { precacheListProblems } from "./client/cache-rules.ts";
import {
  checkedWeight,
  kB,
  keepPracticeFiles,
  practiceFiles,
  SCRIPTS_BUDGET_BYTES,
} from "./scripts/offline/practice-files.ts";

type ManifestTransform = NonNullable<
  SerwistOptions["manifestTransforms"]
>[number];

// Keeps, of Next.js's static files, only those the practice page loads, so
// the teacher pages' code, Clerk's included, stays off the phone. Serwist
// runs it before turning the build's paths into URLs, as keepPracticeFiles
// needs.
const keepOnly =
  (distDir: string, files: readonly string[]): ManifestTransform =>
  (entries) => ({
    manifest: keepPracticeFiles(entries, distDir, files),
    warnings: [],
  });

// Fails the build if the list holds anything the phone may not keep (such as
// the sign-in pages), or misses what the practice app needs. Runs last, on
// the final URLs.
const checkList: ManifestTransform = (entries) => {
  const problems = precacheListProblems(entries.map((entry) => entry.url));
  if (problems.length > 0) {
    throw new Error(
      `The service worker's list of files is wrong (client/cache-rules.ts):\n${problems.join("\n")}`,
    );
  }
  return { manifest: entries, warnings: [] };
};

// Pages that Next.js generates are listed by URL, not found by a file
// pattern: where Next.js writes them depends on the build (Vercel's build
// uses its own layout), and a pattern that finds nothing would quietly leave
// them out. Their version is the build's ID, so each deployment replaces them.
// (Serwist's own `additionalPrecacheEntries` would be added after checkList,
// which would then not see them.)
const addGeneratedPages =
  (buildId: string): ManifestTransform =>
  (entries) => ({
    manifest: [
      ...entries,
      ...["/practice", "/manifest.webmanifest"].map((url) => ({
        url,
        revision: buildId,
        size: 0,
      })),
    ],
    warnings: [],
  });

const config = await serwist.withNextConfig((nextConfig) => {
  const distDir = nextConfig.distDir;
  const buildId = readFileSync(path.join(distDir, "BUILD_ID"), "utf8").trim();
  const practice = practiceFiles(distDir);
  // Printed on every build, so the practice app's weight can be followed.
  const weight = checkedWeight(distDir, practice.scripts);
  console.log(
    `The practice app's JavaScript: ${kB(weight)} compressed (budget ${kB(SCRIPTS_BUDGET_BYTES)})`,
  );
  return {
    swSrc: "client/service-worker/sw.ts",
    swDest: "public/sw.js",
    // Serwist would add every prerendered page, the sign-in and teacher pages
    // included.
    precachePrerendered: false,
    globPatterns: [
      // JavaScript, CSS and fonts, of which keepPracticeFiles keeps the
      // practice page's. Serwist's own list leaves the fonts out.
      `${distDir}/static/**/*.{js,css,woff2}`,
      "public/icons/*.png",
    ],
    manifestTransforms: [
      keepOnly(distDir, [
        ...practice.scripts,
        ...practice.styles,
        ...practice.assets,
      ]),
      addGeneratedPages(buildId),
    ],
  };
});

const serwistConfig = {
  ...config,
  manifestTransforms: [...(config.manifestTransforms ?? []), checkList],
};

export default serwistConfig;
