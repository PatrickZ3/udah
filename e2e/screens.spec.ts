import { expect, test, type Page } from "@playwright/test";

// Layout check across breakpoints: screenshots for review (e2e/screens/) plus assertions
// that fail on regressions. Phone (390) is also pixel-compared to an approved baseline.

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
      expect(navBox.width, "phone: bottom bar spans the width").toBe(size.width);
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

test("phone Today is unchanged", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveScreenshot("today-390-baseline.png", { fullPage: true, maxDiffPixelRatio: 0.001 });
});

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
    await expect(page.getByRole("dialog").getByLabel(/How many .* do you have now\?/)).toBeVisible();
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
