import { expect, test, type Page } from "@playwright/test";

// Layout check across breakpoints: screenshots for review (e2e/screens/) plus assertions
// that fail on regressions.

const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 800 },
  { width: 900, height: 1000 },
  { width: 390, height: 844 },
] as const;

async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
});

for (const size of WIDTHS) {
  test(`Today at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.screenshot({ path: `e2e/screens/today-${size.width}.png`, fullPage: true });

    // Never a horizontal scrollbar.
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowX, "horizontal overflow").toBeLessThanOrEqual(0);

    // Nothing inside a dose card spills past its edge.
    const spills = await page.locator("main li").evaluateAll((cards) =>
      cards.flatMap((card) => {
        const c = card.getBoundingClientRect();
        return [...card.querySelectorAll("a, button, p, span")]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && (r.right > c.right + 0.5 || r.left < c.left - 0.5))
          .map(() => card.textContent?.slice(0, 40));
      }),
    );
    expect(spills, "content overflowing a card").toEqual([]);

    const nav = page.getByRole("navigation", { name: "Main" });
    const navBox = (await nav.boundingBox())!;
    if (size.width < 768) {
      // Floating pill (PR #27): inset a little from each edge, never wider than the screen.
      expect(navBox.width, "phone: floating bar nearly spans the width").toBeGreaterThanOrEqual(size.width - 32);
      expect(navBox.x + navBox.width).toBeLessThanOrEqual(size.width);
    } else if (size.width < 1024) {
      expect(navBox.width, "tablet: icon rail").toBeLessThanOrEqual(96);
      expect(navBox.height).toBeGreaterThanOrEqual(size.height - 1);
    } else {
      expect(navBox.width, "desktop: full sidebar").toBeGreaterThan(200);
      // The sidebar stays pinned and full height after scrolling to the bottom.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const pinned = (await nav.boundingBox())!;
      expect(pinned.y).toBeCloseTo(0, 0);
      expect(pinned.height).toBeGreaterThanOrEqual(size.height - 1);
      await page.screenshot({ path: `e2e/screens/today-${size.width}-scrolled.png` });
      await page.evaluate(() => window.scrollTo(0, 0));
      // Two columns, list ≈ 2× the aside.
      const list = (await page.getByTestId("today-list").boundingBox())!;
      const aside = (await page.getByTestId("today-aside").boundingBox())!;
      // ≈ 2:1 from 1280px; at 1024 the aside's 20rem minimum takes priority (still the list is wider).
      expect(list.width / aside.width).toBeGreaterThan(size.width >= 1280 ? 1.7 : 1);
      expect(list.width / aside.width).toBeLessThan(2.4);
      expect(aside.width).toBeGreaterThanOrEqual(320);
      expect(aside.x).toBeGreaterThan(list.x + list.width);
    }
  });
}

for (const width of [1440, 390]) {
  test(`dose modal at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 700 ? 900 : 844 });
    await page.goto("/");
    await page.getByRole("link", { name: /^More options for/ }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `e2e/screens/dose-modal-${width}.png` });
    const box = (await dialog.boundingBox())!;
    if (width >= 768) {
      // Centred dialog.
      expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
      expect(box.width).toBeLessThanOrEqual(576);
    } else {
      // Bottom sheet.
      expect(box.width).toBe(width);
    }
  });
}

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`medications + modals at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/medications");
    await expect(page.getByRole("heading", { level: 1, name: "My medications" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Scheduled · / })).toBeVisible(); // data streamed in
    await page.screenshot({ path: `e2e/screens/meds-${size.width}.png`, fullPage: true });

    // Details open as a modal, not a page.
    await page.getByRole("link", { name: /View history and details/ }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(page.url()).toMatch(/\/medications\?med=/);
    await page.screenshot({ path: `e2e/screens/med-modal-${size.width}.png` });

    // Edit stacks on top; closing it returns to the medication.
    await dialog.getByRole("link", { name: "Edit" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: /^Edit / })).toBeVisible();
    await page.screenshot({ path: `e2e/screens/edit-modal-${size.width}.png` });
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "I refilled it" })).toBeVisible();

    // Refill too.
    await page.getByRole("dialog").getByRole("link", { name: "I refilled it" }).click();
    await expect(page.getByRole("dialog").getByLabel(/How many .* (did you get|do you have now)\?/)).toBeVisible();
    await page.screenshot({ path: `e2e/screens/refill-modal-${size.width}.png` });
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

    // A dose from the recent log stacks on the medication, and Close goes back to it.
    await page.getByRole("dialog").getByRole("link", { name: /, \d{1,2}:\d{2} [AP]M/ }).first().click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Log dose" })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "I refilled it" })).toBeVisible();

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowX).toBeLessThanOrEqual(0);
  });
}

test("brand icons and manifest are wired in", async ({ page, request }) => {
  await page.goto("/");
  const links = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"], link[rel="manifest"]').evaluateAll((els) =>
    els.map((el) => `${el.getAttribute("rel")} ${el.getAttribute("href")}`),
  );
  expect(links).toEqual(
    expect.arrayContaining([
      "icon /brand/favicon.svg",
      "icon /brand/favicon-32.png",
      "apple-touch-icon /brand/apple-touch-icon.png",
      "mask-icon /brand/favicon-mono.svg",
      "manifest /manifest.webmanifest",
    ]),
  );
  expect(links.some((l) => l.includes("favicon.ico")), "old Next.js favicon is gone").toBe(false);

  // Browsers fetch the manifest and icons without a session cookie.
  const manifest = await (await request.get("/manifest.webmanifest", { headers: { cookie: "" } })).json();
  expect(manifest.name).toBe("Udah?");
  const urls = [...manifest.icons.map((i: { src: string }) => i.src), "/brand/favicon.svg", "/brand/favicon-32.png", "/brand/apple-touch-icon.png", "/brand/favicon-mono.svg"];
  for (const url of urls) expect((await request.get(url, { headers: { cookie: "" } })).status(), url).toBe(200);
});

test("desktop sidebar logo: whole Cek beside the word", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const logo = page.getByRole("navigation", { name: "Main" }).getByText("Udah?", { exact: true }).filter({ visible: true });
  await expect(logo).toBeVisible();
  const cek = logo.locator("xpath=preceding-sibling::*[local-name()='svg']");
  const [c, t] = [(await cek.boundingBox())!, (await logo.boundingBox())!];
  expect(c.width).toBeGreaterThanOrEqual(60); // the whole drawing, not a crop
  expect(c.x + c.width).toBeLessThanOrEqual(t.x); // beside, not over, the word
  expect(Math.abs(c.y + c.height / 2 - (t.y + t.height / 2))).toBeLessThan(6); // vertically centred
  await page.screenshot({ path: "e2e/screens/sidebar-logo-1280.png", clip: { x: 0, y: 0, width: 260, height: 160 } });
});

test("desktop: the not-medical-advice note is centred at the bottom of the content, not in the sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/medications"); // short page, so "bottom" means the bottom of the screen
  await expect(page.getByRole("heading", { name: /^Scheduled · / })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByText(/records what you report/)).toHaveCount(0);
  const note = page.locator("main").getByText("Udah? records what you report. It does not give medical advice.");
  await expect(note).toBeVisible();
  const [n, m] = [(await note.boundingBox())!, (await page.locator("main").boundingBox())!];
  const textWidth = await note.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect();
  });
  expect(Math.abs(textWidth.x + textWidth.width / 2 - (m.x + m.width / 2))).toBeLessThan(2); // centred in the content
  expect(900 - (n.y + n.height)).toBeLessThan(60); // at the bottom of the screen
  await page.screenshot({ path: "e2e/screens/meds-1440.png" });
});

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`day history at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    const strip = page.getByRole("list", { name: "This week" });
    await expect(strip.getByRole("listitem")).toHaveCount(7);
    await expect(strip.locator('[aria-current="date"]')).toHaveAccessibleName(/today/);
    await page.screenshot({ path: `e2e/screens/today-strip-${size.width}.png` });

    // A past day: same screen, its date as the heading, today-only cards gone.
    const past = strip.getByRole("link").first();
    if ((await past.getAttribute("aria-current")) !== "date") {
      await past.click();
      await expect(page.getByText("Viewing a past day")).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to today" })).toBeVisible();
      await expect(page.getByText(/wasn't logged\. Did you take/)).toHaveCount(0);
      await expect(page).toHaveURL(/\?date=\d{4}-\d{2}-\d{2}$/);
      await page.screenshot({ path: `e2e/screens/past-day-${size.width}.png`, fullPage: true });
    }

    // Calendar button → History (this month, from today); Today stays highlighted in the nav.
    await page.goto("/");
    await page.getByRole("link", { name: "Open history" }).filter({ visible: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "History" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();

    // Current month: today starts selected (when it has doses, which the seed guarantees).
    await expect(page.getByRole("button", { name: /, today, / })).toHaveAttribute("aria-pressed", "true");

    // Changing month starts a fresh selection: one day selected and one tab stop, or none if the month is empty.
    await page.getByRole("link", { name: "Previous month" }).click();
    await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
    const selectable = await page.locator("button[data-day]").count();
    await expect(page.locator('button[data-day][aria-pressed="true"]')).toHaveCount(Math.min(1, selectable));
    await expect(page.locator('button[data-day][tabindex="0"]')).toHaveCount(Math.min(1, selectable));

    // The rest runs on the month of 7 days ago: always seeded (30 days of history) and always has a
    // selectable day other than its default, even on the 1st of a month.
    const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(Date.now() - 7 * 86_400_000).slice(0, 7);
    await page.goto(`/history?month=${month}`);
    const pressed = page.locator('button[data-day][aria-pressed="true"]');
    await expect(pressed).toHaveCount(1);
    const defaultKey = (await pressed.getAttribute("data-day"))!;

    // Tapping a day swaps the day card and writes ?day= in place (no new history entry).
    const historyLength = await page.evaluate(() => history.length);
    const otherKey = (await page.locator('button[data-day][aria-pressed="false"]').first().getAttribute("data-day"))!;
    const other = page.locator(`button[data-day="${otherKey}"]`);
    await other.click();
    await expect(other).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(`button[data-day="${defaultKey}"]`)).toHaveAttribute("aria-pressed", "false");
    await expect(page).toHaveURL(new RegExp(`[?&]day=${otherKey}$`));
    expect(await page.evaluate(() => history.length), "replaceState: no new history entry").toBe(historyLength);
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: /^\w+day, \w{3} \d+$/ })).toHaveText(
      new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" }).format(new Date(`${otherKey}T00:00:00Z`)),
    );

    // Arrow keys move focus between days.
    await other.focus();
    await page.keyboard.press("ArrowRight"); // `other` is the first selectable day, so there's always a next one
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-day"))).not.toBe(otherKey);

    // Reload keeps the day; Back from "Open this day" returns to it.
    await page.reload();
    await expect(other).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: "Open this day" }).click();
    await expect(page).toHaveURL(new RegExp(`/(\\?date=${otherKey})?$`));
    await page.goBack();
    await expect(other).toHaveAttribute("aria-pressed", "true");

    // A ?day= outside the month (or garbage) falls back to the default.
    for (const bad of ["2020-01-01", "nope"]) {
      await page.goto(`/history?month=${month}&day=${bad}`);
      await expect(page.locator(`button[data-day="${defaultKey}"]`)).toHaveAttribute("aria-pressed", "true");
    }
    await expect(page.getByRole("link", { name: "Open this day" })).toBeVisible();
    await page.screenshot({ path: `e2e/screens/history-${size.width}.png`, fullPage: true });

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowX).toBeLessThanOrEqual(0);
  });
}
