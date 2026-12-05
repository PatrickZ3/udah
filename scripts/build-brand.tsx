// Renders the brand icons from the same React components the app uses, so Cek is
// identical everywhere: SVG files, plus PNGs (rendered from those SVGs in headless
// Chromium) where platforms don't take SVG: iPhone home screen, PWA install, old tabs.
// Re-run after changing components/Cek.tsx or brand-icons.tsx:
//   npm run brand:build
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppIcon, AppIconMono, Favicon, FaviconMono, PwaIcon } from "@/components/brand-icons";

// React adds a class for the app's layout; it means nothing in a standalone file.
const markup = (el: React.ReactElement) => renderToStaticMarkup(el).replaceAll(' class="shrink-0"', "");

const svgs: Record<string, React.ReactElement> = {
  "app-icon.svg": <AppIcon />,
  "app-icon-mono.svg": <AppIconMono />,
  "pwa-192.svg": <PwaIcon size={192} />,
  "pwa-512.svg": <PwaIcon size={512} />,
  "favicon.svg": <Favicon />,
  "favicon-mono.svg": <FaviconMono />,
};

const pngs: Record<string, [React.ReactElement, number]> = {
  "apple-touch-icon.png": [<PwaIcon key="a" size={180} />, 180], // iOS rounds the corners itself
  "pwa-192.png": [<PwaIcon key="p1" size={192} />, 192], // maskable
  "pwa-512.png": [<PwaIcon key="p2" size={512} />, 512], // maskable
  "app-icon-192.png": [<AppIcon key="i1" size={192} />, 192], // "any": rounded tile, transparent corners
  "app-icon-512.png": [<AppIcon key="i2" size={512} />, 512],
  "favicon-32.png": [<Favicon key="f" size={32} />, 32], // for browsers without SVG favicons
};

async function main() {
  for (const [name, el] of Object.entries(svgs)) {
    writeFileSync(`public/brand/${name}`, `<?xml version="1.0" encoding="UTF-8"?>\n${markup(el)}\n`);
    console.log(`public/brand/${name}`);
  }

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const [name, [el, px]] of Object.entries(pngs)) {
      await page.setViewportSize({ width: px, height: px });
      await page.setContent(`<html><body style="margin:0;background:transparent">${markup(el)}</body></html>`);
      await page.screenshot({ path: `public/brand/${name}`, omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } });
      console.log(`public/brand/${name}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
