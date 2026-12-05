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

/**
 * Cek, the green cicak. Decorative (aria-hidden): always shown next to words that
 * say the same thing, never scolds, and stays out of serious moments.
 */
export function Cek({ mood, size = 96 }: { mood: CekMood; size?: number }) {
  const f = FACES[mood];
  return (
    <svg width={size} height={size} viewBox="0 0 240 240" aria-hidden="true" className="shrink-0">
      <path d="M138 186 C 172 210, 210 192, 200 160 C 193 138, 168 146, 176 164" fill="none" stroke="var(--cek-green)" strokeWidth="14" strokeLinecap="round" />
      <path d="M100 140 L70 122 M140 140 L170 122 M102 178 L78 194 M138 178 L162 194" stroke="var(--cek-light)" strokeWidth="15" strokeLinecap="round" />
      {FEET.map(([cx, cy, toes]) => (
        <g key={`${cx}-${cy}`} fill="var(--cek-green)">
          <circle cx={cx} cy={cy} r="9" />
          {toes.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="5" />
          ))}
        </g>
      ))}
      <ellipse cx="120" cy="160" rx="38" ry="42" fill="var(--cek-light)" />
      <ellipse cx="120" cy="167" rx="22" ry="26" fill="#E3F4EC" />
      <circle cx="120" cy="96" r="52" fill="var(--cek-light)" />
      <g fill="var(--cek-green)">
        <circle cx="90" cy="62" r="5" />
        <circle cx="150" cy="66" r="4" />
        <circle cx="138" cy="50" r="3" />
      </g>
      <ellipse cx="88" cy="114" rx="9" ry="5" fill="var(--cek-cheek)" opacity="0.8" />
      <ellipse cx="152" cy="114" rx="9" ry="5" fill="var(--cek-cheek)" opacity="0.8" />
      {f.sclera && (
        <>
          <circle cx="100" cy="92" r="15" fill="#FFFFFF" />
          <circle cx="140" cy="92" r="15" fill="#FFFFFF" />
        </>
      )}
      <path d={f.eyes} fill={f.eyesFilled ? INK : "none"} stroke={f.eyesFilled ? "none" : INK} strokeWidth="4" strokeLinecap="round" />
      <path d={f.mouth} fill={f.mouthFilled ? INK : "none"} stroke={f.mouthFilled ? "none" : INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {f.extra && <path d={f.extra} fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
