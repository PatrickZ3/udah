import { expect, test, type Page } from "@playwright/test";

// Screenshots for an outside designer (docs/design/current/). Opt-in so normal e2e runs don't rewrite docs:
//   DESIGN_SNAPSHOT=1 npx playwright test design-snapshot
test.skip(!process.env.DESIGN_SNAPSHOT, "set DESIGN_SNAPSHOT=1 to refresh docs/design/current/");

const OUT = "docs/design/current";
const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

for (const size of SIZES) {
  test(`sign in (${size.name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/sign-in");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await page.screenshot({ path: `${OUT}/sign-in-${size.name}.png`, fullPage: true });
  });

  test(`signed-in screens (${size.name})`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize(size);
    const shot = async (name: string, fullPage = false) => {
      await expect(page.getByText(/^Loading/)).toHaveCount(0); // wait for streamed Suspense content
      await page.screenshot({ path: `${OUT}/${name}-${size.name}.png`, fullPage });
    };

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await shot("today", true);

    await page.locator(`main a[href*="dose="]`).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await shot("log-dose");

    await page.goto("/medications");
    await expect(page.getByRole("heading", { name: /^Scheduled · / })).toBeVisible();
    await shot("medications", true);

    await page.getByRole("link", { name: /View history and details/ }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await shot("medication-detail");

    await page.goto("/medications?add=1");
    await expect(page.getByRole("dialog")).toBeVisible();
    await shot("add-medication");

    await page.goto("/settings");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await shot("settings", true);
  });
}
