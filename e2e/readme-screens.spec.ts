import { expect, test, type Page } from "@playwright/test";

// Screenshots for the README (docs/screenshots/). Opt-in so normal e2e runs don't rewrite them:
//   npx tsx scripts/seed.ts && README_SHOTS=1 npx playwright test readme-screens
// Seeded demo patient only (synthetic data). Pharmacies use made-up names; the map tiles are real.
test.skip(!process.env.README_SHOTS, "set README_SHOTS=1 to refresh docs/screenshots/");
test.use({ deviceScaleFactor: 2 });

const OUT = "docs/screenshots";

async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

async function shot(page: Page, name: string) {
  await expect(page.getByText(/^Loading/)).toHaveCount(0); // streamed Suspense content is in
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // no focus ring on a modal's Close
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

test("phone screens", async ({ page, context }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, "today");

  await page.locator(`main a[href*="dose="]`).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shot(page, "log-dose");

  await page.goto("/insights?range=30");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, "insights");

  await page.goto("/report");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, "doctor-report");

  await page.goto("/medications?drug=02295288"); // the seeded Atorvastatin; Health Canada is called live
  await expect(page.getByRole("dialog").getByRole("heading", { name: /ATORVASTATIN/ })).toBeVisible();
  await shot(page, "drug-details");

  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 43.6532, longitude: -79.3832 });
  const place = (id: number, lat: number, lon: number, name: string, extratags: object) => ({ osm_type: "node", osm_id: id, lat: String(lat), lon: String(lon), category: "amenity", type: "pharmacy", name, extratags });
  await page.route("https://nominatim.openstreetmap.org/**", (r) =>
    r.fulfill({
      json: [
        place(1, 43.6551, -79.3801, "Corner Pharmacy", { opening_hours: "Mo-Fr 08:00-22:00; Sa-Su 09:00-21:00", phone: "+1 416-555-0100" }),
        place(2, 43.6508, -79.3869, "Queen Street Drugs", { opening_hours: "24/7", phone: "+1 416-555-0101" }),
        place(3, 43.6589, -79.3884, "Market Pharmacy", {}),
      ],
    }),
  );
  await page.goto("/medications?pharmacies=1");
  await page.getByRole("button", { name: "Find pharmacies near me" }).click();
  await expect(page.getByRole("figure", { name: /Map/ })).toBeVisible();
  await page.waitForLoadState("networkidle"); // map tiles
  await shot(page, "pharmacies");
});

test("desktop Today", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, "today-desktop");
});
