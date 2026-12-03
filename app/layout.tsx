import type { Metadata } from "next";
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
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        {/* Must stay visible on every screen (CLAUDE.md: not medical software). */}
        <footer className="px-5 py-4 text-center text-muted-foreground">
          Udah? records what you report. It isn&apos;t medical advice.
        </footer>
      </body>
    </html>
  );
}
