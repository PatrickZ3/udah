import type { MetadataRoute } from "next";

// Installable web app (PWA). Icons come from public/brand/ (npm run brand:build).
// Colours are tokens from docs/design/tokens.md: bg and primary.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Udah?",
    short_name: "Udah?",
    description: "Taken your meds yet? A personal medication tracker.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F6F2",
    theme_color: "#0F5E4F",
    icons: [
      { src: "/brand/app-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/brand/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/brand/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
