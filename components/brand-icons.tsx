import { Cek, CEK_HEX } from "@/components/Cek";

// The app icon set (concept C): Cek waving on the teal tile. Rendered to public/brand/
// by scripts/build-brand.tsx, so every file draws the same Cek as the app.
// Plain SVG with literal colours: these files live outside the app's CSS.

const BRAND = "#0F5E4F"; // tokens.md: primary
const INK = "#15221D"; // tokens.md: ink
const XMLNS = "http://www.w3.org/2000/svg";

// Cek's drawn bounds in its 240 viewBox (feet to tail) are centred at (128.5, 128.5),
// not (120, 120): the tail pulls right. Place him by that centre so icons look centred.
const CEK_CENTRE = 128.5;
const centredAt = (centre: number, size: number) => centre - (CEK_CENTRE * size) / 240;

type IconProps = { size?: number };

/** Rounded tile with the whole Cek: the app icon (home screen, about, share). */
export function AppIcon({ size = 512 }: IconProps) {
  return (
    <svg xmlns={XMLNS} width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Udah?">
      <rect width="512" height="512" rx="112" fill={BRAND} />
      {/* ~64% of the tile, like the mockup's app icon */}
      <Cek mood="hello" colors={CEK_HEX} x={centredAt(256, 500)} y={centredAt(256, 500)} size={500} />
    </svg>
  );
}

/**
 * PWA icon, "maskable" (also the iPhone home-screen icon, which iOS rounds itself): full-bleed teal (the OS cuts its own shape) with Cek inside the
 * central safe circle (80% of the width), so no launcher crop clips him.
 */
export function PwaIcon({ size = 512 }: IconProps) {
  return (
    <svg xmlns={XMLNS} width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Udah?">
      <rect width="512" height="512" fill={BRAND} />
      {/* 420 keeps the drawing's corners inside the 205px safe circle */}
      <Cek mood="hello" colors={CEK_HEX} x={centredAt(256, 420)} y={centredAt(256, 420)} size={420} />
    </svg>
  );
}

/** Simplified for 16–32px (tab, bookmarks): just Cek's face on the tile, body dropped. */
export function Favicon({ size = 32 }: IconProps) {
  return (
    <svg xmlns={XMLNS} width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Udah?">
      <rect width="32" height="32" rx="7" fill={BRAND} />
      <Cek mood="hello" crop="head" colors={CEK_HEX} x={1} y={2} size={30} />
    </svg>
  );
}

/** One colour, transparent background: the whole Cek (print, monochrome themes). */
export function AppIconMono({ size = 512, color = INK }: IconProps & { color?: string }) {
  return (
    <svg xmlns={XMLNS} width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Udah?">
      <Cek mood="hello" mono={color} x={0} y={0} size={512} />
    </svg>
  );
}

/** One colour, face only: small sizes and Safari's pinned-tab mask icon. */
export function FaviconMono({ size = 32, color = INK }: IconProps & { color?: string }) {
  return (
    <svg xmlns={XMLNS} width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Udah?">
      <Cek mood="hello" crop="head" mono={color} x={0} y={0} size={32} />
    </svg>
  );
}
