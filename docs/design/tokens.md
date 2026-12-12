# Udah? design tokens

Taken from the mockups in `source/` and `screens/`. Match these and don't invent new colours or sizes. If a screen needs something that isn't here, ask first.

## Colours

| Token | Hex | Used for |
|---|---|---|
| `bg` | `#F5F6F2` | App background (warm off-white) |
| `surface` | `#FFFFFF` | Cards, sheets, inputs |
| `surface-muted` | `#EEF1EE` | Segmented controls, quiet panels |
| `ink` | `#15221D` | Main text |
| `ink-muted` | `#4A5852` | Secondary text, dates, captions |
| `ink-soft` | `#3E4B45` | Unselected tab text |
| `border` | `#E3E7E2` | Card borders, dividers |
| `border-strong` | `#C9D2CD` | Secondary button borders, inactive dots |
| `primary` | `#0F5E4F` | Primary buttons, links, "taken" state |
| `primary-hover` | `#0A4439` | Hover/pressed primary |
| `primary-soft` | `#E3F0EB` | Selected rows, soft primary buttons |
| `primary-tint` | `#DCE8E3` | Avatar circle, chips |
| `warning-bg` | `#FDF1E1` | Refill / missed banners |
| `warning-border` | `#F0D3A8` | Banner border |
| `warning-ink` | `#8A4B0B` | Warning text and icons |
| `warning-ink-strong` | `#5E3307` | Warning headings ("5 days left"), Refill link |
| `missed` | `#D48A2C` | Missed/skipped bars in charts |
| `missed-strong` | `#C2410C` | Missed status ring |
| `info` | `#2F7DD1` | Info icons, location dot |
| `cek-green` | `#4FA683` | Cek mascot body accents |
| `cek-light` | `#7FC4A8` | Cek mascot body |
| `cek-cheek` | `#F4A7A0` | Cek cheeks |

Never show a status by colour alone. Always add a word or an icon (taken ✓, skipped, missed).

## Type

- Font: **Atkinson Hyperlegible** (400 and 700), fallback `system-ui, sans-serif`.
- Scale used in the mockups:

| Role | Size | Weight |
|---|---|---|
| Page title (h1) | 28px, line-height 1.15 | 700 |
| Big number (stats) | 32px | 700 |
| Section title | 20–22px | 700 |
| Card title / medication name | 17px | 700 |
| **Body** | **16px** (the mockups use 15px; bump it up to meet the ≥16px rule) | 400 |
| Secondary text | 14px | 400 |
| Captions, chart labels | 13px (12px is the minimum, only for chart axes) | 400 |

## Spacing

- 4px base: 2, 4, 6, 8, 10, 12, 16, 18, 20, 24.
- Screen padding: 24px top, 20px sides, bottom clears the floating phone nav: `max(104px, 80px + safe-area-inset-bottom)`.
- Gap between cards: 18px. Inside cards: 8–12px.
- Card padding: 16px, or 14px 16px for compact rows.

## Shape

- Cards: radius **16px**, 1px `border`, white background, no heavy shadows.
- Buttons and inputs: radius **12px**, height **48px** (never below 44px).
- Segmented control: outer 12px, inner buttons 9px, height 40px.
- Avatar and round icon buttons: 44px circle.
- Pills and progress dots: 4px.

## Components (as in the mockups)

- **Primary button:** `primary` background, white 700 text, 48px high, radius 12px.
- **Secondary button:** white background, 1px `border-strong`, `ink` text.
- **Soft button (Snooze):** `primary-soft` background, 2px `primary` border, `primary` text.
- **Refill banner:** `warning-bg` with a `warning-border` border, warning icon and text, and a "Refill" link in `warning-ink-strong`.
- **Bottom nav (phone):** floating white pill (12px from the sides, radius 36px, 1px `border`, soft shadow), 12px above the bottom or 12px into the iPhone home-indicator inset; 5 items, each icon + word. Current page: `primary-tint` pill with a thin `primary` ring. Desktop uses a sidebar and two columns instead.
- **Cek:** SVG component with `mood` and `size` props (see `source/Cek.html` and `source/CekKit.html`). Always paired with words, and kept out of serious moments.

## Layout

- Phone frame: 390 × 844. Single column.
- Desktop (`source/DesktopToday.html`): sidebar plus a two-column content area.
