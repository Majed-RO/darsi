import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";

import { ar } from "@/messages/ar";

import "./globals.css";

// next/font downloads the font at build time and serves it from Darsi's own
// domain, so phones never contact Google (ADR 010). Only the Arabic subset is
// preloaded; the Latin one (the minus sign, Western digits) loads when a page
// uses it. --font-sans is the variable the shadcn/ui theme in globals.css reads.
const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-sans",
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: ar.app.name, template: `%s · ${ar.app.name}` },
  description: ar.app.description,
  icons: { icon: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${plexArabic.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
