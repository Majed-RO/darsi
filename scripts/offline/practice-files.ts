// Which of the build's files the practice app needs on the phone (ADR 013).
// For each page, Next.js writes the list of files the page loads: the runtime
// that every page shares (`build-manifest.json`), and the page's own
// JavaScript and CSS, with its layouts and its error and not-found screens
// (`page_client-reference-manifest.js`). Both stay in place with Vercel's
// build adapter, which moves the page's HTML elsewhere. The service worker
// keeps only these files, so the teacher pages' code, Clerk's included, stays
// off a student's phone.

import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { brotliCompressSync } from "node:zlib";

import { z } from "zod";

import { holdsClerkCode } from "../../client/cache-rules.ts";

/** The practice page's folder in the build, and its name in the lists. */
const PAGE_FOLDER = path.join(
  "server",
  "app",
  "(student)",
  "(practice)",
  "practice",
);
const PAGE_NAME = "/(student)/(practice)/practice/page";
const PAGE_ENTRY = "[project]/app/(student)/(practice)/practice/page";

/** The most first-load JavaScript the practice app may weigh, compressed. */
export const SCRIPTS_BUDGET_BYTES = 250_000;

/** Paths inside the build's folder, such as "static/chunks/0a1b2c3d.js". */
export type PracticeFiles = {
  /** The JavaScript a browser loads, without the polyfills it skips. */
  scripts: string[];
  styles: string[];
  /** Files the styles use: the fonts. */
  assets: string[];
};

const buildManifestSchema = z.object({
  rootMainFiles: z.array(z.string()).min(1),
});

const clientManifestSchema = z.object({
  clientModules: z.record(
    z.string(),
    z.object({ chunks: z.array(z.string()) }),
  ),
  entryJSFiles: z.record(z.string(), z.array(z.string())),
  entryCSSFiles: z.record(z.string(), z.array(z.object({ path: z.string() }))),
});

/**
 * The files the practice page loads, read from the lists in the build's
 * folder (`.next`).
 *
 * The polyfills are left out: they're marked `noModule`, so every browser
 * Next.js supports skips them.
 *
 * @throws {Error} if a list is missing or not as expected, for example after
 *   Next.js changes where it writes them: the build must stop rather than
 *   leave the phone without the practice app.
 */
export function practiceFiles(distDir: string): PracticeFiles {
  const folder = path.join(distDir, PAGE_FOLDER);
  const runtime = readList(
    path.join(folder, "page", "build-manifest.json"),
    (text) => buildManifestSchema.parse(JSON.parse(text)),
  );
  const own = readList(
    path.join(folder, "page_client-reference-manifest.js"),
    (text) => clientManifestSchema.parse(evaluateManifest(text)),
  );
  if (!own.entryJSFiles[PAGE_ENTRY]?.length) {
    throw new Error(
      `The practice page's own files aren't listed under ${PAGE_ENTRY} (ADR 013)`,
    );
  }

  const scripts = new Set(runtime.rootMainFiles);
  for (const files of Object.values(own.entryJSFiles)) {
    for (const file of files) scripts.add(file);
  }
  // Client components the page may load later; the same files today.
  for (const { chunks } of Object.values(own.clientModules)) {
    for (const chunk of chunks) scripts.add(chunk.replace(/^\/_next\//, ""));
  }

  const styles = new Set(
    Object.values(own.entryCSSFiles).flatMap((files) =>
      files.map((file) => file.path),
    ),
  );
  // The root layout imports the app's styles and font, so a page without a
  // stylesheet means the lists changed, not the app: offline, the practice
  // app would open unstyled.
  if (styles.size === 0) {
    throw new Error(
      `The practice page's stylesheets aren't listed (ADR 013). Has Next.js changed its lists?`,
    );
  }
  const assets = new Set(
    [...styles].flatMap((style) =>
      stylesheetAssets(style, readFileSync(path.join(distDir, style), "utf8")),
    ),
  );

  return {
    scripts: [...scripts].sort(),
    styles: [...styles].sort(),
    assets: [...assets].sort(),
  };
}

/** Reads one of the build's lists, saying which one failed. */
function readList<T>(file: string, parse: (text: string) => T): T {
  try {
    return parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(
      `Can't read the practice page's list of files at ${file} (ADR 013). Has Next.js changed where its build writes it?`,
      { cause: error },
    );
  }
}

/**
 * The client manifest is a script that stores the page's lists in
 * `globalThis.__RSC_MANIFEST`. It's run in an empty context, with no access
 * to Node.js.
 */
function evaluateManifest(text: string): unknown {
  const context: { __RSC_MANIFEST?: Record<string, unknown> } = {};
  runInNewContext(text, context);
  return context.__RSC_MANIFEST?.[PAGE_NAME];
}

/**
 * The build's files a stylesheet uses (`url(…)`), as paths inside the
 * build's folder. Data URLs, other sites and the site's own other files
 * (such as `/icons/…`) are left out.
 *
 * @example stylesheetAssets("static/chunks/a.css", "src:url(../media/f.woff2)")
 *   // ["static/media/f.woff2"]
 */
export function stylesheetAssets(stylesheet: string, css: string): string[] {
  const folder = path.posix.dirname(stylesheet);
  return [...css.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/g)]
    .map((match) => match[1]!)
    .filter((url) => !/^(?:[a-z]+:|\/\/|#)/i.test(url))
    .flatMap((url) => {
      if (url.startsWith("/_next/")) return [url.slice("/_next/".length)];
      if (url.startsWith("/")) return [];
      return [path.posix.normalize(path.posix.join(folder, url))];
    });
}

/**
 * Of the service worker's list, keeps the build's files only if the practice
 * page loads them; other entries (the icons) stay. Each entry's URL must
 * still be its file's path (".next/static/chunks/0a1b2c3d.js"), as it is
 * before Serwist turns paths into URLs.
 *
 * @throws {Error} if a file the practice page loads isn't in the list, or a
 *   file kept holds Clerk's code.
 */
export function keepPracticeFiles<Entry extends { url: string }>(
  entries: readonly Entry[],
  distDir: string,
  files: readonly string[],
): Entry[] {
  const fromBuild = (file: string) =>
    file.startsWith(`${path.posix.normalize(distDir)}/`);
  const wanted = new Set(files.map((file) => path.posix.join(distDir, file)));
  const kept = entries.filter(
    (entry) => !fromBuild(entry.url) || wanted.has(entry.url),
  );
  const found = new Set(kept.map((entry) => entry.url));
  const problems = [
    ...[...wanted]
      .filter((file) => !found.has(file))
      .map((file) => `not found: ${file}`),
    ...kept
      .map((entry) => entry.url)
      .filter(
        (file) => fromBuild(file) && holdsClerkCode(readFileSync(file, "utf8")),
      )
      .map((file) => `holds Clerk's code: ${file}`),
  ];
  if (problems.length > 0) {
    throw new Error(
      `The practice app's files are wrong (scripts/offline/practice-files.ts):\n${problems.join("\n")}`,
    );
  }
  return kept;
}

/**
 * The scripts' weight, compressed with brotli as Vercel serves them.
 *
 * @throws {Error} above the budget, so the practice app can't grow on a
 *   student's phone unnoticed.
 */
export function checkedWeight(
  distDir: string,
  scripts: readonly string[],
  budget = SCRIPTS_BUDGET_BYTES,
): number {
  const weight = scripts.reduce(
    (sum, file) =>
      sum + brotliCompressSync(readFileSync(path.join(distDir, file))).length,
    0,
  );
  if (weight > budget) {
    throw new Error(
      `The practice app's JavaScript is over its budget: ${kB(weight)} compressed, ${kB(budget)} allowed (scripts/offline/practice-files.ts)`,
    );
  }
  return weight;
}

/** A size as people read it: "191.6 kB". */
export function kB(bytes: number): string {
  return `${(bytes / 1000).toFixed(1)} kB`;
}
