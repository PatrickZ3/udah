# Udah? current style snapshot

Taken from the code on 2026-12-05: `app/globals.css`, `app/layout.tsx` and `components/`. This is what's built now, not a proposal. The app is Tailwind CSS 4 with shadcn/ui (Base UI). The original design intent is in `docs/design/tokens.md`.

All screenshots use synthetic demo data. Phone is 390 × 844, desktop is 1440 × 900. Page shots are full-page; modal shots show the visible screen only.

| Screen | Phone | Desktop |
|---|---|---|
| Sign in | `sign-in-phone.png` | `sign-in-desktop.png` |
| Today | `today-phone.png` | `today-desktop.png` |
| Log a dose (modal) | `log-dose-phone.png` | `log-dose-desktop.png` |
| My medications | `medications-phone.png` | `medications-desktop.png` |
| Medication detail (modal) | `medication-detail-phone.png` | `medication-detail-desktop.png` |
| Add medication (modal) | `add-medication-phone.png` | `add-medication-desktop.png` |
| Settings | `settings-phone.png` | `settings-desktop.png` |

## Colours

Light theme only; there is no dark mode. The class column gives the Tailwind name (e.g. `bg-primary-soft`, `text-ink-muted`).

| Token | Hex | Tailwind class | Used for |
|---|---|---|---|
| `--bg` | `#f5f6f2` | `background` | Page background |
| `--surface` | `#ffffff` | `surface`, `card`, `popover` | Cards, inputs, nav |
| `--surface-muted` | `#eef1ee` | `surface-muted`, `muted` | Hover, quiet fills |
| `--ink` | `#15221d` | `ink`, `foreground` | Main text; toast background |
| `--ink-muted` | `#4a5852` | `ink-muted`, `muted-foreground` | Secondary text, "Upcoming" |
| `--ink-soft` | `#3e4b45` | `ink-soft` | "Skipped" status |
| `--line` | `#e3e7e2` | `border` | Card borders, dividers |
| `--line-strong` | `#c9d2cd` | `border-strong`, `input` | Input and secondary-button borders, toggle off |
| `--brand` | `#0f5e4f` | `primary`, `ring` | Primary buttons, links, "Taken", focus ring |
| `--brand-hover` | `#0a4439` | `primary-hover` | Primary button hover |
| `--brand-soft` | `#e3f0eb` | `primary-soft`, `secondary`, `accent` | Selected choice, active nav item, Snooze |
| `--brand-tint` | `#dce8e3` | `primary-tint` | Pill tile background, avatar |
| `--warning-bg` | `#fdf1e1` | `warning-bg` | Refill banner, selected skip reason |
| `--warning-border` | `#f0d3a8` | `warning-border` | Refill banner border |
| `--warning-ink` | `#8a4b0b` | `warning-ink` | "Not logged yet", warning text |
| `--warning-ink-strong` | `#5e3307` | `warning-ink-strong` | Refill link, chip text |
| `--missed` | `#d48a2c` | `missed` | Missed accents |
| `--missed-strong` | `#c2410c` | `missed-strong`, `destructive` | "Missed" status, errors |
| `--info` | `#2f7dd1` | `info` | Info accents |
| `--cek-green` | `#4fa683` | `cek-green` | Mascot body |
| `--cek-light` | `#7fc4a8` | `cek-light` | Mascot highlights |
| `--cek-cheek` | `#f4a7a0` | `cek-cheek` | Mascot cheeks |
| (literal) | `#ffffff` | `primary-foreground` | Text on primary |

Modal backdrop: `ink` at 40% opacity. Focus ring: 3px `ring` at 50% opacity.

## Type

- **Font:** Atkinson Hyperlegible Next (Google Fonts via `next/font`), falling back to `system-ui, sans-serif`. It's the only font, used for headings too.
- **Weights used:** 400 (regular) and 700 (bold, nearly all emphasis). 500 appears once.
- **Sizes in use:**

| Size | Where |
|---|---|
| 64px | Sign-in wordmark "Udah?" |
| 40px | Desktop sidebar wordmark |
| 32px | Big numbers (days / tablets left) |
| 28px, line-height 1.15, bold | Every `h1` (global rule) |
| 22px | Sign-up heading |
| 20px (`text-xl`) | Modal titles, section titles, form header |
| 18px (`text-lg`) | Cek speech bubble, form section labels, dose sheet text |
| 17px | Medication name on cards |
| 16px (`text-base`) | Body, buttons, inputs (the minimum for body text) |
| 14px (`text-sm`) | Secondary text, disclaimer, uppercase section labels |

## Radius

| Token | Value | Used for |
|---|---|---|
| `--radius-card` (`rounded-card`) | 16px | Cards, desktop modal |
| `--radius-control` / `--radius` (`rounded-control`, `rounded-lg`) | 12px | Buttons, inputs, choices, pill tile, toast |
| shadcn scale | sm 7.2px · md 9.6px · xl 16.8px · 2xl 21.6px · 3xl 26.4px · 4xl 31.2px | Derived from `--radius` (rarely used) |
| (literal) | 20px top corners | Phone bottom sheet |
| (literal) | 14px | Sidebar logo tile |
| `rounded-full` | — | Status check, avatar, toggle, skip-reason chips |

## Shadows

Almost none: cards use a 1px border instead. The only shadow is `shadow-lg` on the Undo toast.

## Spacing

- **App shell (`main`):** max width 1152px (`max-w-6xl`). 18px gap between blocks.
  - Phone: 20px sides, 24px top, 96px bottom (clears the bottom nav).
  - Tablet (768px+): 40px all round.
  - Desktop (1024px+): 32px sides. 1280px+: 48px sides.
- **Today on desktop:** two columns, `2fr | min 20rem 1fr`, with a 32px gap.
- **Cards:** 16px padding. 12–16px gaps inside.
- **Modals:** 20px sides on phone, 24px on desktop. 20px between sections.
- **Heights:** buttons and inputs 48px (large buttons 56px), icon buttons 48 × 48. Close buttons and text links are at least 44px tall. Bottom nav is 76px.
- **Breakpoints:** phone < 768px (bottom nav); tablet 768–1023px (80px icon rail); desktop ≥ 1024px (240px sidebar, 256px at 1280px+).

## Motion

Only with `motion-safe`; reduced motion shows a static check.

- `check-pop`: 420ms overshoot scale, on the Taken check.
- `burst`: 650ms fading ring, behind the Taken check.
- `toast-in`: 200ms slide up.

## Shared components

| Component | File | What it looks like |
|---|---|---|
| Button | `components/ui/button.tsx` | 48px tall, 12px radius, 16px bold text. Variants: **default** (green fill, white text), **outline** (white, `border-strong`, regular weight), **soft** (`primary-soft` with a 2px green border, used for Snooze), **ghost**, **destructive** (missed-strong at 10% fill), **link**. |
| Input | `components/ui/input.tsx` | 48px tall, white, 1px `border-strong`, 12px radius, 16px horizontal padding. |
| Label | `components/ui/label.tsx` | Bold field label above the input. |
| Choice / chip | `components/choice.tsx` | Radio as a box: white with a `border-strong` edge. When selected: 2px green border, `primary-soft` fill, bold green text (Taken/Skipped, Daily/Weekly/Interval). The chip version is fully round and turns warning-orange when selected (skip reasons). |
| Modal | `components/modal.tsx` | Native `<dialog>`. Phone: bottom sheet, full width, up to 92% of the screen tall, 20px top corners. 768px+: centred card, max 576px wide, 16px radius. Title is 20px bold with a 44px × close button. |
| AppNav | `components/app-nav.tsx` | Phone: fixed white bottom bar with icon and label. Tablet: 80px icon rail. Desktop: white sidebar with the Cek logo, active item in `primary-soft` with green text, user and sign out at the bottom. |
| Cek / CekSays | `components/Cek.tsx`, `cek-says.tsx` | Green gecko mascot (SVG; moods hello, udah, taken, sleepy, missed) next to a white speech bubble with an 18px message. The bubble has a 16px radius except a small bottom-left corner. |
| PillTile | `components/pill-tile.tsx` | 40px (or 48px) `primary-tint` square, 12px radius, green pill icon at 45°. |
| StatusBadge | `components/status-badge.tsx` | Always an icon plus a word. Taken: green filled circle with a white check, bold green text. Not logged yet: dashed circle, warning-ink. Missed: alert circle, missed-strong. Skipped: skip icon, ink-soft. Upcoming: clock, ink-muted. |
| MarkTakenButton / DoseSheet | `components/dose-controls.tsx`, `dose-sheet.tsx` | One-tap Taken on a dose card. The dose sheet is a white card with the pill tile, the name (20px), the schedule and a status badge. |
| LogDoseForm | `components/log-dose-form.tsx` | Taken / Skipped choice, time input with a "Now" button, a "Use the scheduled time" link and a full-width Save button. |
| RefillSheet / SupplyForm | `components/refill-sheet.tsx`, `supply-form.tsx` | "How many do you have now?" with a number input and a Save button. |
| Refill banner | `app/(app)/page.tsx` | `warning-bg` card with a `warning-border` border, alert icon, bold warning text and an underlined "Refill" link. |
| SoundToggle | `components/sound-toggle.tsx` | White card row with a 56 × 32px switch: grey when off, green when on, white knob. |
| Toast (Undo) | `components/feedback.tsx` | Dark `ink` pill, max 384px wide, white text, underlined "Undo". Sits above the bottom nav on phone and 32px from the bottom on desktop. |
| FormHeader | `components/form-header.tsx` | Three columns: back link, centred 20px title, action. |
| Disclaimer | `components/disclaimer.tsx` | 14px `ink-muted` line at the bottom of every screen: "Udah? records what you report. It does not give medical advice." Centred under the content on desktop. |
