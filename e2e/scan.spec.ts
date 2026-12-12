import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// V2 scan the DIN. The camera is faked with a canvas stream showing a label, so tesseract really
// reads it in the browser. The confirm screen calls Health Canada from the server (needs the network).

test.beforeEach(async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
});

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

/** Replace the camera with a white "label" that has `text` across the middle. */
async function fakeCamera(page: Page, text: string) {
  await page.addInitScript((label) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 960;
      const draw = () => {
        const g = c.getContext("2d")!;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = "#000";
        g.font = "bold 72px monospace";
        g.fillText(label, 120, 500);
      };
      draw();
      setInterval(draw, 100); // a canvas stream only emits frames when the canvas is painted
      return c.captureStream(10);
    };
  }, text);
}

test("Scan: reads the DIN on device, confirms the product, then fills Add medication", async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(baseURL!)) external.push(r.url());
  });
  await fakeCamera(page, "DIN 02295288");

  await page.goto("/medications?add=1");
  await page.getByRole("dialog").getByRole("link", { name: "Scan the label" }).click();
  await expect(page.getByText(/Fit the DIN inside the box/)).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole("button", { name: "Take photo" }).click();
  await page.waitForURL(/\/medications\/scan\?din=02295288/, { timeout: 60_000 });
  // OCR files come from our own origin, never a CDN.
  expect(external).toEqual([]);

  await expect(page.getByText("Cek, cek! Is this your medication?")).toBeVisible();
  await expect(page.getByText("DIN 02295288")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /ATORVASTATIN/ })).toBeVisible();
  await expect(page.getByText(/^Source: Health Canada Drug Product Database\. Retrieved /)).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole("link", { name: "Yes, set the schedule" }).click();
  const add = page.getByRole("dialog", { name: "Add medication" });
  await expect(add.getByLabel("Medication name")).toHaveValue(/ATORVASTATIN/);
  await expect(add.getByLabel(/^DIN/)).toHaveValue("02295288");
});

test("Scan: no DIN in view says so and keeps the camera open", async ({ page }) => {
  await fakeCamera(page, "Take one tablet daily");
  await page.goto("/medications/scan");
  await expect(page.getByText(/Fit the DIN inside the box/)).toBeVisible();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByText(/Couldn't find a DIN/)).toBeVisible({ timeout: 60_000 });
  await expect(page).toHaveURL(/\/medications\/scan$/);
});

test("Scan: Fix it corrects a misread DIN; an unknown one offers other ways in", async ({ page }) => {
  await page.goto("/medications/scan?din=02295288");
  await page.getByRole("link", { name: "Fix it" }).click();
  await page.getByLabel(/^DIN/).fill("00000001");
  await page.getByRole("button", { name: "Look it up" }).click();
  await expect(page.getByText(/has no product with that DIN/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Scan again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Enter it yourself" })).toBeVisible();
});

test("Scan: no camera access still offers typing the DIN", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await page.goto("/medications/scan");
  await expect(page.getByText(/camera isn't available/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeDisabled();
  await page.getByRole("link", { name: "Type the DIN instead" }).click();
  await expect(page.getByRole("dialog", { name: "Add medication" })).toBeVisible();
});
