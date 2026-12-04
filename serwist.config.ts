// Builds the service worker after `next build` (ADR 013): `serwist build`
// bundles client/service-worker/sw.ts into public/sw.js, together with the
// list of files to keep on the phone, read from the finished build. Running
// after the build, instead of inside it, keeps Serwist out of Next.js's
// rendering, so it works with Turbopack and cacheComponents.
import { serwist, type SerwistOptions } from "@serwist/next/config";

import { mayBeCached } from "./client/cache-rules.ts";

type ManifestTransform = NonNullable<
  SerwistOptions["manifestTransforms"]
>[number];

// Next.js writes the web app manifest's content to a ".body" file; the
// browser asks for it without the suffix.
const manifestUrl: ManifestTransform = (entries) => ({
  manifest: entries.map((entry) => ({
    ...entry,
    url: entry.url.replace(/\.webmanifest\.body$/, ".webmanifest"),
  })),
  warnings: [],
});

// Fails the build if the list holds anything the phone may not keep, such as
// the sign-in pages. Runs last, on the final URLs.
const onlyAllowedUrls: ManifestTransform = (entries) => {
  const refused = entries
    .map((entry) => entry.url)
    .filter((url) => !mayBeCached(url));
  if (refused.length > 0) {
    throw new Error(
      `The service worker may not cache these (client/cache-rules.ts): ${refused.join(", ")}`,
    );
  }
  return { manifest: entries, warnings: [] };
};

const config = await serwist({
  swSrc: "client/service-worker/sw.ts",
  swDest: "public/sw.js",
  // Serwist would add every prerendered page, the sign-in and teacher pages
  // included. Only the practice app's page is listed, below.
  precachePrerendered: false,
  globPatterns: [
    // JavaScript, CSS and fonts. Serwist's own list leaves the fonts out.
    ".next/static/**/*.{js,css,woff2}",
    // The practice app's page, prerendered. Serwist turns it into /practice.
    ".next/server/app/practice.html",
    ".next/server/app/manifest.webmanifest.body",
    "public/icons/*.png",
  ],
  manifestTransforms: [manifestUrl],
});

const serwistConfig = {
  ...config,
  manifestTransforms: [...(config.manifestTransforms ?? []), onlyAllowedUrls],
};

export default serwistConfig;
