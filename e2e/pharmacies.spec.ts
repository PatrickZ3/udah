import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// V3 pharmacies near you (a modal). The location is faked and OpenStreetMap search + map tiles are stubbed, so no network.

const here = { latitude: 43.6532, longitude: -79.3832 };
const places = [
    { osm_type: "node", osm_id: 1, lat: "43.6562", lon: "-79.3832", category: "amenity", type: "pharmacy", name: "Corner Pharmacy", extratags: { opening_hours: "24/7", phone: "+1 416-555-0100" } },
    { osm_type: "way", osm_id: 2, lat: "43.6542", lon: "-79.3832", category: "amenity", type: "pharmacy", name: "Hours Unknown Drugs", extratags: {} },
    { osm_type: "node", osm_id: 3, lat: "43.6552", lon: "-79.3832", category: "amenity", type: "pharmacy", name: "Always Closed Rx", extratags: { opening_hours: "Mo-Su off" } },
    { osm_type: "node", osm_id: 4, lat: "43.6832", lon: "-79.3832", category: "amenity", type: "pharmacy", name: "Far Away Pharmacy", extratags: { opening_hours: "24/7" } },
  ];

test.beforeEach(async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
});

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test("Pharmacies: asks on tap, lists nearest first, filters, and links to directions and calls", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(here);
  let url = "";
  await page.route("https://nominatim.openstreetmap.org/**", (r) => {
    url = r.request().url();
    return r.fulfill({ json: places });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/medications?pharmacies=1");
  await expectNoAxeViolations(page);

  await page.getByRole("button", { name: "Find pharmacies near me" }).click();
  const list = page.getByRole("list", { name: "Pharmacies, nearest first" });
  await expect(list.getByRole("heading")).toHaveText(["1. Hours Unknown Drugs", "2. Corner Pharmacy", "3. Far Away Pharmacy"]);
  // Only a box around the rounded location goes to OpenStreetMap.
  expect(new URL(url).searchParams.get("viewbox")).toBe("-79.4451,43.6979,-79.3209,43.6081");
  await expect(page.getByText("Using your location for this search only. Not saved.")).toBeVisible();
  await expect(list.getByText("Hours not listed. Call to confirm")).toBeVisible();
  await expect(page.getByRole("figure", { name: /Map of your location/ }).getByText("© OpenStreetMap contributors")).toBeVisible();
  await expect(page.getByRole("link", { name: /OpenStreetMap contributors/ })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  await expectNoAxeViolations(page);

  const corner = list.getByRole("listitem").filter({ hasText: "Corner Pharmacy" });
  await expect(corner.getByText("Open 24 hours")).toBeVisible();
  await expect(corner.getByRole("link", { name: "Call Corner Pharmacy" })).toHaveAttribute("href", "tel:+14165550100");
  await expect(corner.getByRole("link", { name: /^Directions to Corner Pharmacy/ })).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=43.6562,-79.3832");

  await page.getByRole("button", { name: "Open now" }).click();
  await expect(list.getByRole("heading", { name: "Always Closed Rx" })).toBeVisible();
  await expect(list.getByText("Closed now")).toBeVisible();
  await page.getByRole("button", { name: "Within 2 km" }).click();
  await expect(list.getByRole("heading", { name: "Far Away Pharmacy" })).toBeHidden();
  await page.getByRole("button", { name: "List only" }).click();
  await expect(page.getByRole("figure")).toBeHidden();
});

test("Pharmacies: a denied location explains how to turn it on", async ({ page }) => {
  await page.goto("/medications?pharmacies=1");
  await page.getByRole("button", { name: "Find pharmacies near me" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText(/Location is off for this site/);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("Pharmacies: OpenStreetMap down shows an error, not an empty list", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(here);
  await page.route("https://nominatim.openstreetmap.org/**", (r) => r.fulfill({ status: 503, body: "busy" }));
  await page.goto("/medications?pharmacies=1");
  await page.getByRole("button", { name: "Find pharmacies near me" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText(/Couldn't reach OpenStreetMap/);
});

test("Pharmacies: a full first page adds a close-by search, and its failure keeps the first results", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(here);
  // 40 results (Nominatim's maximum), all ~3 km away, so the close-by search must run.
  const far = Array.from({ length: 40 }, (_, i) => ({ osm_type: "node", osm_id: 100 + i, lat: "43.6802", lon: "-79.3832", category: "amenity", type: "pharmacy", name: `Far ${i}`, extratags: {} }));
  const near = [{ osm_type: "node", osm_id: 1, lat: "43.6542", lon: "-79.3832", category: "amenity", type: "pharmacy", name: "Right Here Pharmacy", extratags: {} }];
  const radii: string[] = [];
  let secondFails = false;
  await page.route("https://nominatim.openstreetmap.org/**", (r) => {
    const box = new URL(r.request().url()).searchParams.get("viewbox")!.split(",").map(Number);
    radii.push((box[2] - box[0]).toFixed(2));
    if (radii.length === 1) return r.fulfill({ json: far });
    return secondFails ? r.fulfill({ status: 429, body: "slow down" }) : r.fulfill({ json: near });
  });
  await page.goto("/medications?pharmacies=1");
  const list = page.getByRole("list", { name: "Pharmacies, nearest first" });

  await page.getByRole("button", { name: "Find pharmacies near me" }).click();
  await expect(list.getByRole("heading").first()).toHaveText("1. Right Here Pharmacy");
  await expect(page.getByText("The 15 nearest of 41.")).toBeVisible();
  expect(radii).toEqual(["0.12", "0.05"]); // 5 km, then 2 km each way

  secondFails = true;
  radii.length = 0;
  await page.goto("/medications?pharmacies=1");
  await page.getByRole("button", { name: "Find pharmacies near me" }).click();
  await expect(list.getByRole("heading").first()).toHaveText("1. Far 0");
  await expect(page.getByText(/Couldn't reach OpenStreetMap/)).toBeHidden();
});

test("Pharmacies: Drug details links here", async ({ page }) => {
  await page.goto("/medications?drug=02295288");
  await page.getByRole("dialog", { name: "Drug details" }).getByRole("link", { name: "Pharmacies near you" }).click();
  // Stacks on Drug details: closing it goes back there.
  await page.waitForURL(/[?&]drug=02295288&pharmacies=1/);
  const dialog = page.getByRole("dialog", { name: "Pharmacies near you" });
  await expect(dialog.getByRole("button", { name: "Find pharmacies near me" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog", { name: "Drug details" })).toBeVisible();
});
