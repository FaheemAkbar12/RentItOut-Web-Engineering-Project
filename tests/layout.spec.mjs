import { test, expect } from "@playwright/test";
for (const width of [375, 768, 1440])
  test("public pages at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 880 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://**", (r) => r.abort());
    await page.route("http://127.0.0.1:8012/**", (route) =>
      route.fulfill({
        json: [],
        headers: { "Access-Control-Allow-Origin": "*" },
      }),
    );
    await page.goto("/");
    await expect(page.locator(".welcome h1")).toContainText("Rent the gear");
    await expect(page.locator(".categories a")).toHaveCount(4);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.LANDING_PREVIEW)
      await page.screenshot({ path: "test-results/landing" + width + ".png" });
    await page.getByText("Explore marketplace", { exact: false }).click();
    await expect(
      page.getByText("No rental items available yet."),
    ).toBeVisible();
    await expect(page.getByText("No rides found.")).toBeVisible();
    await page.getByLabel("Toggle dark mode").click();
    await page.getByRole("link", { name: "Travel", exact: true }).click();
    await expect(page.getByText("No rides found.")).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.locator(".create summary").click();
    await page.locator(".create").getByText("Offer a ride").click();
    await expect(page).toHaveURL(/login.html/);
    expect(errors).toEqual([]);
  });

test("navbar keeps the main routes and signed-in shortcuts reachable", async ({
  page,
}) => {
  await page.route("https://**", (route) => route.abort());
  await page.route("http://127.0.0.1:8012/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path === "/me" ? { name: "Test Member", admin: true } : [],
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization",
      },
    });
  });
  await page.addInitScript(() => {
    window.Clerk = {
      session: { getToken: async () => "fixture" },
      addListener: () => {},
    };
  });
  await page.goto("/");
  await expect(page.locator(".profile summary")).toBeVisible();
  for (const width of [320, 375, 600, 768, 1001, 1151, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const bar = page.locator("header");
    await expect(bar.locator('[aria-current="page"]')).toHaveText("Home");
    for (const label of ["Rentals", "Travel", "Dashboard"]) {
      await expect(
        bar.getByRole("link", { name: label, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
    if (process.env.NAV_PREVIEW && [375, 1151, 1440].includes(width))
      await bar.screenshot({ path: "test-results/nav-" + width + ".png" });
    for (const menu of [".create", ".profile", "#alerts"]) {
      const trigger = bar.locator(menu + " summary");
      await trigger.click();
      await expect(bar.locator(menu + " .flyout")).toBeInViewport({ ratio: 1 });
      if (menu === ".profile")
        await expect(bar.getByText("Admin", { exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(bar.locator(menu + " .flyout")).toBeHidden();
    }
    expect(await bar.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});
