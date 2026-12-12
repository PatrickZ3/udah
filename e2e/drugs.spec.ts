import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// V2 drug details. The Add medication lookup is checked with /api/drugs mocked in the browser;
// the Drug details page calls Health Canada from the server, so it needs the network.

test.beforeEach(async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
});

async function expectNoAxeViolations(page: import("@playwright/test").Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test("Add medication: pick a Health Canada product and it fills the form", async ({ page }) => {
  await page.route("**/api/drugs?*", (route) => {
    const url = new URL(route.request().url());
    return route.fulfill(
      url.searchParams.has("din")
        ? { json: { fill: { name: "LIPITOR", strength: "20 mg", unit: "tablet", din: "02230713" } } }
        : { json: { matches: [{ din: "02230713", brandName: "LIPITOR", company: "BGP PHARMA ULC" }] } },
    );
  });
  await page.goto("/medications?add=1");
  const add = page.getByRole("dialog");
  await add.getByLabel("Medication name").fill("lipi");
  await expect(add.getByText("1 match from Health Canada.")).toBeVisible();
  await expectNoAxeViolations(page);

  await add.getByRole("button", { name: /^LIPITOR/ }).click();
  await expect(add.getByText("Filled in from Health Canada. Check it matches your label.")).toBeVisible();
  await expect(add.getByText("Health Canada DIN 02230713 · selected")).toBeVisible();
  await expect(add.getByLabel("Medication name")).toHaveValue("LIPITOR");
  await expect(add.getByLabel("Strength (optional)")).toHaveValue("20 mg");
  await expect(add.getByLabel(/^DIN/)).toHaveValue("02230713");
  await expect(add.getByRole("list", { name: "Health Canada products" })).toBeHidden();
});

test("Add medication: 'Enter it manually' closes the list and keeps what was typed", async ({ page }) => {
  await page.route("**/api/drugs?*", (route) => route.fulfill({ json: { matches: [] } }));
  await page.goto("/medications?add=1");
  const add = page.getByRole("dialog");
  await add.getByLabel("Medication name").fill("My own cream");
  await add.getByRole("button", { name: /Enter it manually/ }).click();
  await expect(add.getByRole("list", { name: "Health Canada products" })).toBeHidden();
  await expect(add.getByLabel("Medication name")).toHaveValue("My own cream");
});

test("Drug details opens over the medication and shows Health Canada's data with its source", async ({ page }) => {
  await page.goto("/medications");
  await page.getByRole("link", { name: /View history and details.*Atorvastatin/ }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Drug details" }).click();
  await page.waitForURL(/[?&]drug=02295288/);

  const dialog = page.getByRole("dialog", { name: "Drug details" });
  await expect(dialog.getByRole("heading", { name: /ATORVASTATIN/ })).toBeVisible();
  await expect(page.getByText(/^Source: Health Canada Drug Product Database\. Retrieved /)).toBeVisible();
  await expect(page.getByRole("link", { name: /Open on Health Canada/ })).toHaveAttribute("href", /dpd-bdpp\/info\?lang=eng&code=\d+/);
  await expectNoAxeViolations(page);

  // Closing returns to the medication it was opened from.
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog", { name: "Atorvastatin 20 mg" })).toBeVisible();
});

test("Drug details: unknown DIN shows a message, not an error page", async ({ page }) => {
  await page.goto("/medications?drug=00000001");
  await expect(page.getByText(/has no product with DIN 00000001/)).toBeVisible();
});
