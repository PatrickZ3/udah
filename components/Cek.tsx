export type CekMood = "hello" | "udah" | "taken" | "sleepy" | "missed";

const INK = "#15221D";
const OPEN_EYES = "M93 94a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M133 94a7 7 0 1 0 14 0a7 7 0 1 0 -14 0";

// Faces copied from docs/design/source/Cek.html.
const FACES: Record<CekMood, { eyes: string; eyesFilled: boolean; sclera: boolean; mouth: string; mouthFilled: boolean; extra?: string }> = {
  hello: { eyes: OPEN_EYES, eyesFilled: true, sclera: true, mouth: "M106 116q14 14 28 0", mouthFilled: false }, // smiling
  udah: { eyes: OPEN_EYES, eyesFilled: true, sclera: true, mouth: "M114 120a6 6 0 1 0 12 0a6 6 0 1 0 -12 0", mouthFilled: true }, // asking
  taken: { eyes: "M90 94q10 -12 20 0M130 94q10 -12 20 0", eyesFilled: false, sclera: false, mouth: "M104 114q16 22 32 0z", mouthFilled: true }, // celebrating
  sleepy: {
    eyes: "M90 95h20M130 95h20",
    eyesFilled: false,
    sclera: false,
    mouth: "M106 116q14 14 28 0",
    mouthFilled: false,
    extra: "M172 40h14l-14 14h14M194 20h10l-10 10h10",
  },
  missed: { eyes: OPEN_EYES, eyesFilled: true, sclera: true, mouth: "M108 124q12 -9 24 0", mouthFilled: false, extra: "M86 70l22 7M154 70l-22 7" }, // gently concerned
};

const FEET: [number, number, number[][]][] = [
  [70, 122, [[58, 112], [55, 124], [61, 135]]],
  [170, 122, [[182, 112], [185, 124], [179, 135]]],
  [78, 194, [[66, 188], [64, 200], [72, 208]]],
  [162, 194, [[174, 188], [176, 200], [168, 208]]],
];

export type CekColors = { green: string; light: string; cheek: string; belly: string; white: string; ink: string };

/** In the app Cek follows the theme tokens; standalone SVG files need literal values. */
const TOKEN_COLORS: CekColors = {
  green: "var(--cek-green)",
  light: "var(--cek-light)",
  cheek: "var(--cek-cheek)",
  belly: "#E3F4EC",
  white: "#FFFFFF",
  ink: INK,
};
/** The same tokens as hex (docs/design/tokens.md), for files in public/brand/. */
export const CEK_HEX: CekColors = { green: "#4FA683", light: "#7FC4A8", cheek: "#F4A7A0", belly: "#E3F4EC", white: "#FFFFFF", ink: INK };

// full: the original square canvas; body: tight around the drawing (toes to tail), for
// placing Cek right beside text; head: the face only, for tiny icons.
const VIEWBOX = { full: "0 0 240 240", body: "46 40 166 176", head: "62 40 116 116" } as const;

type CekProps = {
  mood: CekMood;
  size?: number;
  /** "body" trims the empty margin; "head" crops to the face, for tiny icons where the body would be noise. */
  crop?: keyof typeof VIEWBOX;
  colors?: CekColors;
  /** One-colour Cek in this colour, with the eyes and mouth cut out so the face still reads. */
  mono?: string;
  /** Position when nested inside another SVG (an icon). */
  x?: number;
  y?: number;
};

/**
 * Cek, the green cicak. Decorative (aria-hidden): always shown next to words that
 * say the same thing, never scolds, and stays out of serious moments.
 * This is the only drawing of Cek: app UI and public/brand/ icons all render it.
 */
export function Cek({ mood, size = 96, crop = "full", colors = TOKEN_COLORS, mono, x, y }: CekProps) {
  const f = FACES[mood];
  const c = mono ? { ...colors, green: "#fff", light: "#fff" } : colors;
  const body = (
    <>
      <path d="M138 186 C 172 210, 210 192, 200 160 C 193 138, 168 146, 176 164" fill="none" stroke={c.green} strokeWidth="14" strokeLinecap="round" />
      <path d="M100 140 L70 122 M140 140 L170 122 M102 178 L78 194 M138 178 L162 194" stroke={c.light} strokeWidth="15" strokeLinecap="round" />
      {FEET.map(([cx, cy, toes]) => (
        <g key={`${cx}-${cy}`} fill={c.green}>
          <circle cx={cx} cy={cy} r="9" />
          {toes.map(([tx, ty]) => (
            <circle key={`${tx}-${ty}`} cx={tx} cy={ty} r="5" />
          ))}
        </g>
      ))}
      <ellipse cx="120" cy="160" rx="38" ry="42" fill={c.light} />
      {!mono && <ellipse cx="120" cy="167" rx="22" ry="26" fill={c.belly} />}
      <circle cx="120" cy="96" r="52" fill={c.light} />
    </>
  );
  // Features: coloured normally; in mono they are cut-outs (black in the mask), pupils filled back in.
  const cut = "#000";
  const featureInk = mono ? cut : c.ink;
  const face = (
    <>
      {f.sclera && (
        <>
          <circle cx="100" cy="92" r="15" fill={mono ? cut : c.white} />
          <circle cx="140" cy="92" r="15" fill={mono ? cut : c.white} />
        </>
      )}
      <path
        d={f.eyes}
        fill={f.eyesFilled ? (mono ? "#fff" : c.ink) : "none"}
        stroke={f.eyesFilled ? "none" : featureInk}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d={f.mouth} fill={f.mouthFilled ? featureInk : "none"} stroke={f.mouthFilled ? "none" : featureInk} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {f.extra && <path d={f.extra} fill="none" stroke={mood === "sleepy" ? (mono ? "#fff" : c.ink) : featureInk} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
    </>
  );

  if (mono) {
    // Deterministic id (no hooks: Cek renders in Server Components). Identical masks may repeat safely.
    const maskId = `cek-mono-${mood}-${crop}`;
    return (
      <svg x={x} y={y} width={size} height={size} viewBox={VIEWBOX[crop]} aria-hidden="true" className="shrink-0">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
            {body}
            {face}
          </mask>
        </defs>
        <rect width="240" height="240" fill={mono} mask={`url(#${maskId})`} />
      </svg>
    );
  }

  return (
    <svg x={x} y={y} width={size} height={size} viewBox={VIEWBOX[crop]} aria-hidden="true" className="shrink-0">
      {body}
      <g fill={c.green}>
        <circle cx="90" cy="62" r="5" />
        <circle cx="150" cy="66" r="4" />
        <circle cx="138" cy="50" r="3" />
      </g>
      <ellipse cx="88" cy="114" rx="9" ry="5" fill={c.cheek} opacity="0.8" />
      <ellipse cx="152" cy="114" rx="9" ry="5" fill={c.cheek} opacity="0.8" />
      {face}
    </svg>
  );
}
