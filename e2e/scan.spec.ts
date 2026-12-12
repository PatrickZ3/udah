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

/** Replace the camera with a white "label" showing `lines`, one under another. */
async function fakeCamera(page: Page, lines: string[]) {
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
        label.forEach((t, i) => g.fillText(t, 120, 300 + i * 160));
      };
      draw();
      setInterval(draw, 100); // a canvas stream only emits frames when the canvas is painted
      return c.captureStream(10);
    };
  }, lines);
}

test("Scan: reads the DIN on device, confirms the product, then fills Add medication", async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(baseURL!)) external.push(r.url());
  });
  await fakeCamera(page, ["Rx 44173025", "DIN 02295288"]);

  await page.goto("/medications?add=1");
  await page.getByRole("dialog").getByRole("link", { name: "Scan the label" }).click();
  await expect(page.getByText(/Then tap the button/)).toBeVisible();
  await page.getByText(/Where.s the DIN\?/).click();
  await expect(page.getByText(/Look for .DIN. and 8 digits/)).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole("button", { name: "Take photo" }).click();
  // Both numbers are offered; the one after "DIN" is picked, and the user can switch.
  const found = page.getByRole("group", { name: "Numbers found on the label" });
  await expect(found.getByRole("button", { name: "02295288" })).toHaveAttribute("aria-pressed", "true", { timeout: 60_000 });
  await expect(page.getByText(/DIN found\. Wrong number\?/)).toBeVisible();
  await expectNoAxeViolations(page);
  await found.getByRole("button", { name: "44173025" }).click();
  await expect(page.getByRole("button", { name: "Use DIN 44173025" })).toBeVisible();
  await found.getByRole("button", { name: "02295288" }).click();
  await page.getByRole("button", { name: "Use DIN 02295288" }).click();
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

/** A busy box like the Benadryl one: big logo, bullet text, and a small white DIN on pink. */
function drawBox(g: CanvasRenderingContext2D, w: number, h: number, dinPx: number) {
  g.fillStyle = "#B0285E";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#1E3A8A";
  g.font = "bold 160px sans-serif";
  g.fillText("Benadryl", 300, 260);
  g.fillStyle = "#FDE047";
  g.font = "28px sans-serif";
  ["• Skin itch    • Démangeaisons cutanées", "• Hives    • Urticaire", "• Sneezing    • Éternuements"].forEach((t, i) => g.fillText(t, 300, 420 + i * 44));
  g.fillStyle = "#fff";
  g.font = `${dinPx}px sans-serif`;
  g.fillText("20 CAPSULES / GÉLULES", w - 420, h - 120);
  g.fillText("DIN 02304252", w - 300, h - 70);
}

test("Scan: a small white DIN on a coloured box is found by the zoomed second read", async ({ page }) => {
  await page.addInitScript((draw) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 1920;
      c.height = 1080;
      const paint = () => new Function("g", "w", "h", "d", `(${draw})(g, w, h, d)`)(c.getContext("2d"), c.width, c.height, 22);
      paint();
      setInterval(paint, 100);
      return c.captureStream(10);
    };
  }, drawBox.toString());
  await page.goto("/medications/scan");
  await expect(page.getByText(/Then tap the button/)).toBeVisible();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByRole("button", { name: "Use DIN 02304252" })).toBeVisible({ timeout: 60_000 });
});

test("Scan: a photo from the camera app is read the same way", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await page.goto("/medications/scan");
  await expect(page.getByText(/camera isn't available/)).toBeVisible();
  const png = await page.evaluate((draw) => {
    const c = document.createElement("canvas");
    c.width = 3024;
    c.height = 2268;
    new Function("g", "w", "h", "d", `(${draw})(g, w, h, d)`)(c.getContext("2d"), c.width, c.height, 34);
    return c.toDataURL("image/png").split(",")[1];
  }, drawBox.toString());
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Use the camera app" }).click();
  await (await chooser).setFiles({ name: "label.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByRole("button", { name: "Use DIN 02304252" })).toBeVisible({ timeout: 60_000 });
});

test("Scan: no DIN in view says so, and Retake goes back to the camera", async ({ page }) => {
  await fakeCamera(page, ["Take one tablet daily"]);
  await page.goto("/medications/scan");
  await expect(page.getByText(/Then tap the button/)).toBeVisible();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByText(/Couldn't find a DIN/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /^Use DIN/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Retake" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeEnabled();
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

test("Scan: the phone nav hides while the scanner is open and comes back after leaving", async ({ page }) => {
  await fakeCamera(page, ["NO NUMBERS HERE"]);
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole("navigation", { name: "Main" });
  await page.goto("/medications/scan");
  await expect(nav).toBeHidden();
  // A client-side leave: Next keeps the scanner page in the DOM (hidden), which used to keep the nav hidden.
  await page.getByRole("link", { name: "Close scanner" }).click();
  await page.waitForURL(/\/medications\?add=1/);
  await expect(nav).toBeVisible();
});
