import { IBM_Plex_Sans_Arabic } from "next/font/google";

// next/font downloads the font at build time and serves it from Darsi's own
// domain, so phones never contact Google (ADR 010). Only the Arabic subset is
// preloaded; the Latin one (the minus sign, Western digits) loads when a page
// uses it. --font-sans is the variable the shadcn/ui theme in globals.css reads.
// Shared by the root layout and app/global-error.tsx, which replaces it.
export const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-sans",
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
  display: "swap",
});

/** The classes of every page's <html>: the font, full height, smooth text. */
export const htmlClassName = `${plexArabic.variable} h-full antialiased`;
