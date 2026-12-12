import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";

// Designed by the Braille Institute for low-vision readers: distinct shapes for
// easily confused characters (I l 1, O 0), which matters when reading doses.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
  // Next has no metrics for this font yet, so it can't size-match a fallback.
  adjustFontFallback: false,
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Udah?",
  description: "Taken your meds yet? A personal medication tracker.",
  // Generated from components/Cek.tsx by `npm run brand:build`; the manifest is app/manifest.ts.
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/brand/apple-touch-icon.png", sizes: "180x180" },
    other: { rel: "mask-icon", url: "/brand/favicon-mono.svg", color: "#0F5E4F" },
  },
  appleWebApp: { title: "Udah?" },
};

// Browser UI colour on phones (address bar, PWA title bar): tokens.md primary.
// viewportFit "cover": without it iOS reports every env(safe-area-inset-*) as 0, so the phone nav sat on the home indicator.
export const viewport: Viewport = { themeColor: "#0F5E4F", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
