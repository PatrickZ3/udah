import { expect, test, type Locator, type Page } from "@playwright/test";

// The demo account is shared by other specs: put every dose logged from yesterday back to not logged.
async function removeLogged(page: Page, logged: Locator) {
  while ((await logged.count()) > 0) {
    const n = await logged.getByRole("listitem").count();
    await logged.getByRole("link", { name: /^Add details:/ }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: /^Remove this record/ }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    if (n === 1) await expect(logged).toHaveCount(0);
    else await expect(logged.getByRole("listitem")).toHaveCount(n - 1);
  }
}

// Today: a one-tap Mark taken on yesterday's dose moves it from "Did you miss any?" to
// "Logged from yesterday" (below today's doses), where it stays until midnight with Add details.
test("missed: Mark taken moves the card under today's doses, with Add details", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
  const missed = page.getByRole("region", { name: "Did you miss any?" });
  const logged = page.getByRole("region", { name: "Logged from yesterday" });
  await page.getByRole("heading", { name: "Your day" }).waitFor(); // the doses stream in after the header
  await removeLogged(page, logged); // leftovers from an earlier failed run
  const before = await missed.getByRole("listitem").count();
  await missed.getByRole("button", { name: /^Mark taken:/ }).first().click();
  await expect(logged.getByRole("link", { name: /^Add details:/ })).toHaveCount(1);
  await page.reload();
  await expect(logged.getByText(/Taken/)).toBeVisible();
  if (before > 1) await expect(missed.getByRole("listitem")).toHaveCount(before - 1);
  else await expect(missed).toHaveCount(0);
  // Below today's doses.
  const meds = (await page.getByRole("region", { name: "Did you take your meds?" }).boundingBox())!;
  expect((await logged.boundingBox())!.y).toBeGreaterThan(meds.y + meds.height);
  await removeLogged(page, logged);
  await expect(missed.getByRole("listitem")).toHaveCount(before);
});
