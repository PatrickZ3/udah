import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Accessibility checks on every built screen, at phone and desktop widths: axe (WCAG A/AA) plus the
// project's own 44 px touch-target rule. Signed in as the seeded demo user (dev data only).

async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

async function expectAccessible(page: Page, screen: string) {
  // Axe reads colours as they are now, so a fade (a button leaving its 50% disabled look, Insights
  // fading in) caught mid-way fails contrast. Check the settled page.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const summary = violations.map((v) => `${v.id}: ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(" ")}`).join("\n")}`);
  expect.soft(summary, `${screen}: axe violations`).toEqual([]);

  // No sideways scrolling: nothing may be wider than the screen. Names the elements that stick out.
  const overflow = await page.evaluate(() => {
    if (document.documentElement.scrollWidth <= window.innerWidth) return [];
    return [...document.querySelectorAll("body *")].flatMap((el) => {
      const r = el.getBoundingClientRect();
      if (r.right <= window.innerWidth + 0.5 || r.width === 0) return [];
      const cls = typeof el.className === "string" ? el.className.slice(0, 60) : "";
      return [`${el.tagName.toLowerCase()}.${cls} right=${Math.round(r.right)}`];
    }).slice(0, 10);
  });
  expect.soft(overflow, `${screen}: wider than the screen`).toEqual([]);

  // Every visible control is at least 44 × 44 px. Links inside running text are exempt (WCAG 2.5.8).
  const small = await page.locator("a, button, input:not([type=hidden]), select, summary, [role=button]").evaluateAll((els) =>
    els.flatMap((el) => {
      // A link stretched over its card with an absolute ::after (dose cards) is as big as the card.
      const stretched = getComputedStyle(el, "::after").position === "absolute" && el instanceof HTMLElement && el.offsetParent;
      const r = (stretched || el).getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") return [];
      if (el.closest("[aria-hidden=true], [inert]")) return [];
      if (el.tagName === "A" && el.parentElement && ["P", "LI", "SPAN"].includes(el.parentElement.tagName) && (el.parentElement.textContent?.trim().length ?? 0) > (el.textContent?.trim().length ?? 0)) return [];
      // A checkbox or radio inside a big <label> is reached through the label.
      if ((el as HTMLInputElement).type === "checkbox" || (el as HTMLInputElement).type === "radio") {
        const label = el.closest("label")?.getBoundingClientRect();
        if (label && label.width >= 44 && label.height >= 44) return [];
      }
      if (r.width >= 44 && r.height >= 44) return [];      const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? el.tagName;
      return [`${el.tagName.toLowerCase()} "${name}" ${Math.round(r.width)}×${Math.round(r.height)}`];
    }),
  );
  expect.soft(small, `${screen}: touch targets under 44 px`).toEqual([]);
}

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
  test.describe(`at ${size.width}px`, () => {
    test.beforeEach(async ({ page }) => page.setViewportSize(size));

    test("signed-out screens", async ({ page }) => {
      for (const path of ["/sign-in", "/sign-up"]) {
        await page.goto(path);
        await expectAccessible(page, path);
      }
    });

    test("signed-in screens and modals", async ({ page }) => {
      await signIn(page);

      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page, "Today");

      await page.getByRole("link", { name: /^More options for/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "dose modal");

      await page.goto("/?add=1");
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "Add medication");

      const pastDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(Date.now() - 3 * 86_400_000);
      await page.goto(`/?date=${pastDay}`);
      await expect(page.getByText("Viewing a past day")).toBeVisible();
      await expectAccessible(page, "past day");

      await page.goto("/history");
      await expect(page.getByRole("heading", { level: 1, name: "History" })).toBeVisible();
      await expectAccessible(page, "History");

      for (const range of [14, 90, "all"]) {
        await page.goto(`/insights?range=${range}`);
        await expect(page.getByRole("heading", { name: "Recorded doses taken" })).toBeVisible();
        await expectAccessible(page, `Insights ${range} days`);
      }

      for (const query of ["", "?range=90", "?from=2026-01-01&to=2025-12-01"]) {
        await page.goto(`/report${query}`);
        await expect(page.getByRole("heading", { level: 1, name: "Doctor report" })).toBeVisible();
        await expectAccessible(page, `Doctor report ${query}`);
      }

      await page.goto("/medications");
      await expect(page.getByRole("heading", { name: /^Scheduled · / })).toBeVisible();
      await expectAccessible(page, "My medications");

      await page.getByRole("link", { name: /View history and details/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "medication details");

      await page.getByRole("dialog").getByRole("link", { name: "Edit" }).click();
      await expect(page.getByRole("dialog").getByRole("heading", { name: /^Edit / })).toBeVisible();
      await expectAccessible(page, "Edit medication");
      await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

      await page.getByRole("dialog").getByRole("link", { name: "I refilled it" }).click();
      await expect(page.getByRole("dialog").getByLabel(/How many .* (did you get|do you have now)\?/)).toBeVisible();
      await expectAccessible(page, "Refill");

      await page.goto("/settings");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page, "Settings");

      await page.goto("/medications?drug=02295288"); // the seeded Atorvastatin's DIN; Health Canada is called live
      await expect(page.getByRole("dialog").getByRole("heading", { name: /ATORVASTATIN/ })).toBeVisible();
      await expectAccessible(page, "Drug details");

      // No camera in headless Chromium, so this checks the scanner's "type it instead" state.
      await page.goto("/medications/scan");
      await expect(page.getByRole("heading", { name: "Scan the DIN" })).toBeVisible();
      await expectAccessible(page, "Scan the DIN");

      await page.goto("/medications/scan?din=02295288");
      await expect(page.getByRole("heading", { level: 2, name: /ATORVASTATIN/ })).toBeVisible();
      await expectAccessible(page, "Is this your medication?");

      await page.goto("/reminders");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page, "Turn on reminders");

      // Pharmacies with a faked location, OpenStreetMap search stubbed and tiles blocked (no network).
      await page.context().grantPermissions(["geolocation"]);
      await page.context().setGeolocation({ latitude: 43.6532, longitude: -79.3832 });
      await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
      await page.route("https://nominatim.openstreetmap.org/**", (r) =>
        r.fulfill({ json: [
          { osm_type: "node", osm_id: 1, lat: "43.6562", lon: "-79.3832", category: "amenity", type: "pharmacy", name: "Corner Pharmacy", extratags: { opening_hours: "24/7", phone: "+1 416-555-0100" } },
          { osm_type: "node", osm_id: 2, lat: "43.6542", lon: "-79.3832", category: "amenity", type: "pharmacy", name: null, extratags: null },
        ] }),
      );
      await page.goto("/medications?pharmacies=1");
      await expectAccessible(page, "Pharmacies (before search)");
      await page.getByRole("button", { name: "Find pharmacies near me" }).click();
      await expect(page.getByRole("figure", { name: /Map/ })).toBeVisible();
      await expectAccessible(page, "Pharmacies near you");
    });
  });
}

test("keyboard: every stop on Today shows focus, and the dose modal opens and closes with keys", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Tab through the page: each focused element draws an outline or a ring (box-shadow), on itself
  // or, for card-stretched links, on its ::after.
  const unseen: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const missing = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const shows = (s: CSSStyleDeclaration) => (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
      return shows(getComputedStyle(el)) || shows(getComputedStyle(el, "::after")) ? null : `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30)}`;
    });
    if (missing) unseen.push(missing);
  }
  expect(unseen, "focused without a visible indicator").toEqual([]);

  const more = page.getByRole("link", { name: /^More options for/ }).first();
  await more.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.contains(document.activeElement)), "focus moves into the modal").toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/dose=/);
});

test("field hints float on focus without moving anything, and Esc hides one without closing the modal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto("/medications?add=1");
  const dialog = page.getByRole("dialog");
  const hint = dialog.getByRole("tooltip", { includeHidden: true }).filter({ hasText: "Started before today?" });
  const field = dialog.getByLabel("Start date");
  const below = dialog.getByLabel("Directions from your label (optional)");
  // The gap between the field and the one under it (focus may scroll the modal, so not page positions).
  const gap = async () => (await below.boundingBox())!.y - (await field.boundingBox())!.y;
  await expect(hint).toBeHidden();
  const before = await gap();

  await field.focus();
  await expect(hint).toBeVisible();
  expect(await gap(), "the bubble floats: the field under it stays put").toBe(before);
  await expect(field).toHaveAccessibleDescription(/Started before today\?/);

  await page.keyboard.press("Escape");
  await expect(hint).toBeHidden();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
