# Step 8b: Day history, design spec (v4)

**Rule for this step: keep every existing screen exactly as it is.** Add only the week strip on Today and the new History page, built from components we already have. Don't restyle anything else.

Files:
- `today-phone.png`, `today-desktop.png`: the **real** Today screenshots with only the new week strip and calendar button added (marked NEW).
- `strip-past-day.png`: the strip when a past day (Thu 3) is selected.
- `history-calendar-*.png`: the new monthly calendar page. These are layout sketches rendered in Inter. Build them with our real components and Atkinson Hyperlegible Next, so they'll look like the rest of the app.

## 1. Week strip on Today (the only change to Today)

Borderless, like the references `how_intuitive_it_is.png` and `how_playful_it_is.png`: **no box or card behind it.**

- **Where:** directly under the header (date line + greeting), above Cek. Phone: full width (20px side padding). Desktop: top of the left column only; the right column doesn't move.
- **7 days, Sunday to Saturday**, equal width. Each day is one button (≥ 48px wide, ~78px tall): weekday (14px), date number (20px bold), and under it a small status icon (16px; same icons as StatusBadge: filled check = all recorded, alert = missed, dashed circle = not logged yet). No colour-only meaning. Future days: number only, `ink-muted`, not clickable.
- **Selected day:** a filled `primary` pill (fully rounded, 24px radius) with white text. When the selected day is today, the icon is replaced by the word "Today".
- **Today when not selected:** weekday and number in bold `primary` text, so it's always easy to find.
- **No other borders, no background behind the strip.**
- **Changing week:** swipe the strip left/right on phone, plus keyboard ←/→ on desktop. To jump further back, use the calendar button (month view).
- **Calendar button (opens History):** 44px round `primary-tint` button with a green calendar icon. Phone: top right of the header, **in place of the SD avatar** (the avatar has no action on phone; the account is in Settings and the bottom nav). Desktop: right end of the strip. `aria-label` "Open history".
- Accessibility: the strip is a list of links with `aria-current="date"` on the selected day; each has an `aria-label` like "Thursday December 3, 3 of 4 recorded, 1 missed".

## 2. Today on a past day

Same screen, same components, with these differences:
- **Header:** the small date line reads "Viewing a past day"; the `h1` is the date ("Thursday, December 3") in place of the greeting.
- **Cek bubble:** Cek mood "hello", message "Looking back at Thursday. You can still log anything you missed."
- **Progress card:** same ring, showing that day ("3 of 4 recorded", sub "1 missed").
- **Hidden on past days:** the refill banner, the "dose from yesterday" card, the Next dose card (desktop) and Add medication (desktop).
- **Dose rows:** unchanged. A missed or not-logged dose opens the existing Log dose modal when tapped, exactly as today.
- **Back to today:** tap today in the strip, or the **"Back to today"** text link (green, 44px tall) on the right of the date line in the header.

## 3. History page: monthly calendar (`/history`)

Mockups: `history-calendar-phone.png` (the visible screen), `history-calendar-phone-full.png` (the whole page scrolled) and `history-calendar-desktop.png`. They show November with Tue, Nov 17 selected. By default the page opens on the current month with today selected.

- **Header:** like My medications: `h1` "History" on the left, a **Today** pill button on the right (outline: white, green border and text, clock icon) in the "+ Add" spot. It goes back to Today.
- **Cek bubble** (CekSays, mood "hello"): the month total, e.g. "95 of 100 doses recorded in November." Phone: under the header. Desktop: top of the right column.
- **Calendar card** (white card, 16px radius, like our other cards):
  - **Month row inside the card:** `‹` and `›` as borderless 48px round icon buttons either side of "November 2026" (20px bold). `›` disabled on the current month. URL `/history?month=YYYY-MM`.
  - **Weekday row:** Sunday first. Phone "S M T W T F S", desktop "Sun Mon…", 14px `ink-muted`.
  - **Days: no boxes or borders.** Each day is a button (phone ≥ 48 × 62px, desktop 84px tall): date number (18px bold), then the day's status icon (18–20px, same icons as StatusBadge). **Desktop also shows the count** ("3/4") under the icon in the status colour.
  - **Selected day:** a filled `primary` rounded rectangle (18px radius) with white number and icon, the same look as the selected day in the Today week strip.
  - **Today:** number in bold `primary` (clock icon) when not selected.
  - **Days before the first medication, and future days:** number only, light grey, regular weight, not clickable.
  - **Legend** under the grid: ✓ All recorded · ! Missed · ◌ Not logged yet (14px, icon + word).
- **Selected day card** (phone: under the calendar; desktop: right column): title "Tuesday, Nov 17" (20px bold); the status line "3 of 4 recorded · Missed" (icon + words); then each dose like the Recent log rows (name bold, time muted on the left, StatusBadge on the right, 1px dividers); and a full-width primary **Open this day** button that goes to `/?date=YYYY-MM-DD`.
- Tapping a day **selects it and updates the day card**; it doesn't navigate. Keyboard: arrow keys move between days, Enter selects. Selected day: `aria-pressed="true"`; each day's `aria-label` reads "Tuesday November 17, 3 of 4 recorded, 1 missed".
- **Nav:** no new item; keep Today highlighted on `/history`.

## Day status (month rows)

"Recorded" = a dose with a `taken` or `skipped` event. Count: `recorded of total`.

| State | Rule | Icon + word | Colour |
|---|---|---|---|
| All recorded | every dose taken or skipped | filled check · "All recorded" | `primary` |
| Missed | any dose missed (past the grace window) | alert circle · "Missed" | `missed-strong` |
| Not logged yet | any dose unconfirmed, none missed | dashed circle · "Not logged yet" | `warning-ink` |
| In progress | today | clock · "In progress" | `ink-muted` |

If a day has both missed and not-logged doses, show Missed.

## Copy
"Recorded", never "adherence". No judgement words. Day boundaries use the profile timezone (decision Q3).
