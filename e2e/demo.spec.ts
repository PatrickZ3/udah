import { expect, test } from "@playwright/test";

// "Try the demo" (step 13): one tap → a seeded throwaway account. Deleted at the end so the
// dev DB keeps no demo users (the daily cleanup would remove it after 24 h anyway).
test("try the demo → seeded data + demo notice → delete", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL("/");

  await expect(page.getByText("You're trying the demo.")).toBeVisible();
  await page.goto("/medications");
  for (const name of ["Metformin", "Lisinopril", "Atorvastatin", "Vitamin D3"]) {
    await expect(page.getByRole("link", { name: new RegExp(`View history and details.*${name}`) })).toBeVisible();
  }

  await page.goto("/settings");
  await page.getByLabel(/Type delete to confirm/).fill("delete");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/\/sign-in\?deleted=1/);
});
