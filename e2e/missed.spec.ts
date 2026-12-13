import { expect, test } from "@playwright/test";

// Today, "Did you miss any?": a one-tap Mark taken on yesterday's dose keeps the card until midnight, with Add details.
test("missed: Mark taken keeps the card with Add details", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
  const missed = page.getByRole("region", { name: "Did you miss any?" });
  const before = await missed.getByRole("listitem").count();
  await missed.getByRole("button", { name: /^Mark taken:/ }).first().click();
  await expect(missed.getByRole("link", { name: /^Add details:/ })).toHaveCount(1);
  await page.reload();
  await expect(missed.getByRole("listitem")).toHaveCount(before);
  await expect(missed.getByText(/Taken/).first()).toBeVisible();
  // Clean up (the demo account is shared by other specs): open the dose and remove the record.
  await missed.getByRole("link", { name: /^Add details:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Remove/ }).click();
  await expect(missed.getByRole("link", { name: /^Add details:/ })).toHaveCount(0);
});
