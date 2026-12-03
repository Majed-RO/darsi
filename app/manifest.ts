import type { MetadataRoute } from "next";

import { ar } from "@/messages/ar";

// Served at /manifest.webmanifest. It makes Darsi installable on a phone; the
// installed app opens on the practice app. The icons are placeholders until
// there's a logo.
export default function manifest(): MetadataRoute.Manifest {
  return {
    // The app's identity once installed: never change it.
    id: "/",
    name: ar.app.name,
    short_name: ar.app.name,
    description: ar.app.description,
    lang: "ar",
    dir: "rtl",
    start_url: "/practice",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        // The glyph sits inside the middle 80%, the safe zone that a phone's
        // icon mask never crops.
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
