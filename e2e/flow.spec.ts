import { expect, test } from "@playwright/test";

// The V1 flow (decision E): sign in → add a medication → log a dose → see it on the medication's
// details, then in Insights and the doctor report (V1.5). A fresh account per run keeps the seeded demo data untouched, and deleting it afterwards
// (in afterEach, so it runs even when the test fails) leaves nothing behind in the dev DB.
const med = "Testamol";

test.afterEach(async ({ page }) => {
  await page.goto("/settings");
  if (!page.url().includes("/settings")) return; // sign-up never finished
  await page.getByLabel(/Type delete to confirm/).fill("delete");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/\/sign-in\?deleted=1/);
});

test("sign up → add medication → mark taken → see it in the recent log, Insights and the report", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("E2E Patient");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@udah.test`);
  await page.getByLabel("Password").fill("e2e-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("/");

  // Daily at 12:00 AM from today: always already due, so it can be logged whenever the test runs.
  await page.goto("/medications?add=1");
  const add = page.getByRole("dialog");
  await add.getByLabel("Medication name").fill(med);
  await add.getByLabel("Medication name").press("Enter"); // Enter in the search must not save the form
  await expect(page).toHaveURL(/\/medications\?add=1/);
  await add.getByLabel("Dose time 1").fill("00:00");
  await add.getByLabel("Directions from your label (optional)").fill("every 6 hours, with food");
  await add.getByRole("button", { name: "Add medication" }).click();
  await page.waitForURL(/\/reminders\?first=1/); // first medication → Turn on reminders

  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^I took it: ${med}`) }).click();
  await expect(page.getByText("Marked taken")).toBeVisible();
  // Logged in one tap; "Add details" stays on the card for side effects or a note.
  await expect(page.getByRole("link", { name: new RegExp(`^Add details: ${med}`) })).toBeVisible();

  // Details: once a side effect or note is saved, the card shows them and the button says "Edit details".
  await page.getByRole("link", { name: new RegExp(`^Add details: ${med}`) }).click();
  const sheet = page.getByRole("dialog", { name: "Log dose" });
  await sheet.getByText("Headache", { exact: true }).click();
  await sheet.getByRole("group", { name: "How bad is the headache?" }).getByText("Mild").click();
  await sheet.getByLabel("Note for your doctor (optional)").fill("After a big dinner");
  await sheet.getByRole("button", { name: "Save dose" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`^Edit details: ${med}`) })).toBeVisible();
  await expect(page.getByRole("list", { name: "Side effects" })).toContainText("Headache · mild");
  await expect(page.getByText("After a big dinner")).toBeVisible();

  // Edit: a second time added today shows on Today right away (decision AE), and the logged dose keeps its log.
  await page.goto("/medications");
  await page.getByRole("link", { name: new RegExp(`View history and details.*${med}`) }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  const edit = page.getByRole("dialog").last();
  await edit.getByRole("button", { name: "Add another time" }).click();
  await edit.getByRole("textbox", { name: "Dose time 2" }).fill("23:59");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(/\/medications\?med=[^&]+$/); // the save reopens the medication's modal
  await page.keyboard.press("Escape");
  await page.waitForURL(/\/medications$/);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Today" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`^Edit details: ${med}`) })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`^I took it: ${med}`) })).toHaveCount(0); // 23:59 isn't due yet
  await expect(page.getByRole("region", { name: "Night · 11:59 PM" })).toContainText(med);

  await page.goto("/medications");
  await page.getByRole("link", { name: new RegExp(`View history and details.*${med}`) }).click();
  const recent = page.getByRole("dialog").getByRole("region", { name: "Recent log" });
  await expect(recent.getByRole("link", { name: /Today, 12:00 AM/ })).toContainText("Taken");
  await expect(recent.getByRole("link", { name: /Today, 12:00 AM/ })).toContainText("Headache · mild");
  await recent.getByRole("link", { name: /Today, 12:00 AM/ }).click();
  await expect(page.getByRole("dialog", { name: "Log dose" }).getByText("Directions: every 6 hours, with food")).toBeVisible();

  await page.goto("/insights");
  await expect(page.getByText("1 of 1 doses")).toBeVisible();
  await expect(page.getByRole("region", { name: "By medication" })).toContainText(`${med}100%`);

  await page.goto("/report");
  await expect(page.getByRole("article", { name: "Report preview" })).toContainText("1 of 1 doses");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/^udah-report-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.pdf$/);

  // Settings → Download my data: the same dose, as JSON.
  await page.goto("/settings");
  const exported = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const file = await exported;
  expect(file.suggestedFilename()).toMatch(/^udah-data-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(await (await import("node:fs/promises")).readFile((await file.path())!, "utf8"));
  expect(data.medications.map((m: { name: string }) => m.name)).toEqual([med]);
  expect(data.doses.map((d: { status: string }) => d.status)).toEqual(["taken"]);
});
