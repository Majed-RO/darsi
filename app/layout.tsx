import type { Metadata, Viewport } from "next";

import { ar } from "@/messages/ar";

import { htmlClassName } from "./font";
import "./globals.css";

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
    <html lang="ar" dir="rtl" className={htmlClassName}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
