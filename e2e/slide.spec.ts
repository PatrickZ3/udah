import { expect, test, type Page } from "@playwright/test";

// The config sets reducedMotion "reduce" for stable screenshots, which hides these animations.
// Here motion is allowed, and real animationstart / transitionstart events prove they run, after
// the page content has loaded (a slide that starts over a "Loading…" fallback is recorded with ":loading").
test.use({ reducedMotion: "no-preference" });

async function signInAndListen(page: Page, path: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo@udah.test");
  await page.getByLabel("Password").fill("udah-demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
  await page.goto(path);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.evaluate(() => {
    const w = window as unknown as { anims: string[]; moves: number };
    w.anims = [];
    w.moves = 0;
    // ":loading" marks a slide that started while a "Loading…" fallback was still on screen.
    document.addEventListener("animationstart", (e) =>
      w.anims.push(e.animationName + (document.querySelector("[data-loading]") ? ":loading" : "")),
    );
    document.addEventListener("transitionstart", (e) => e.propertyName === "transform" && w.moves++);
  });
}
const lastAnimation = (page: Page) => page.evaluate(() => (window as unknown as { anims: string[] }).anims.at(-1));
const pillMoves = (page: Page) => page.evaluate(() => (window as unknown as { moves: number }).moves);

test("Insights: the new range slides in from the side of the tab you picked, and the pill slides", async ({ page }) => {
  await signInAndListen(page, "/insights?range=14");
  let moves = 0;
  for (const [tab, want] of [
    ["90 days", "slide-from-right"],
    ["30 days", "slide-from-left"],
    ["All time", "slide-from-right"],
  ] as const) {
    await page.getByRole("navigation", { name: "Time range" }).getByRole("link", { name: tab }).click();
    await expect.poll(() => lastAnimation(page)).toBe(want);
    await expect.poll(() => pillMoves(page)).toBeGreaterThan(moves);
    moves = await pillMoves(page);
  }
});

test("Doctor report: the period pill slides and the report slides in", async ({ page }) => {
  await signInAndListen(page, "/report");
  await page.getByRole("navigation", { name: "Report period" }).getByRole("link", { name: "90 days" }).click();
  await expect.poll(() => pillMoves(page)).toBeGreaterThan(0);
  await expect.poll(() => lastAnimation(page)).toBe("slide-from-right");
});

test("Today: the selected day's pill slides along the week strip", async ({ page }) => {
  await signInAndListen(page, "/");
  await page.getByRole("list", { name: "This week" }).getByRole("link").first().click();
  await page.waitForURL(/date=/);
  await expect.poll(() => pillMoves(page)).toBeGreaterThan(0);
});

test("Main nav: a later page slides in from the right, an earlier one from the left", async ({ page }) => {
  await signInAndListen(page, "/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: /Settings/ }).click();
  await page.waitForURL(/\/settings/);
  await expect.poll(() => lastAnimation(page)).toBe("slide-from-right");
  await nav.getByRole("link", { name: /Insights/ }).click();
  await page.waitForURL(/\/insights/);
  await expect.poll(() => lastAnimation(page)).toBe("slide-from-left");
  await nav.getByRole("link", { name: /Medications|Meds/ }).click();
  await page.waitForURL(/\/medications/);
  await expect.poll(() => lastAnimation(page)).toBe("slide-from-left");
});
