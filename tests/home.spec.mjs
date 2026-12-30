import { test, expect } from "@playwright/test";

test("home search, responsive previews and catalog filters", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://**", (route) => route.abort());
  await page.route("http://127.0.0.1:8012/**", (route) => {
    const url = new URL(route.request().url()),
      kind = url.searchParams.get("kind");
    const rows = Array.from({ length: 4 }, (_, i) => ({
      kind,
      _id: String(i).padStart(24, "0"),
      title: "Weekend trip " + i,
      category: "Travel equipment",
      images: [],
      city: "Islamabad",
      destination: "Faisalabad",
      departure: "2030-05-01T09:00:00Z",
      price: 1200,
      available: 2,
    }));
    return route.fulfill({
      json: kind ? rows : [],
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("/home.html");
  await expect(page.locator(".item-preview")).toHaveCount(4);
  await expect(page.locator(".ride-preview")).toHaveCount(3);
  await expect(page.locator(".ride-preview").first()).toContainText("2 seats");
  for (const width of [
    320, 375, 430, 540, 600, 701, 768, 820, 1024, 1280, 1440,
  ]) {
    await page.setViewportSize({ width, height: 850 });
    for (const name of ["Rent items", "Travel Buddy"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.locator(".finder form:visible")).toHaveCount(1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator(
            ".finder form:visible input,.finder form:visible button,.home-grid a",
          )
          .evaluateAll((els) =>
            els.every((el) => {
              const rect = el.getBoundingClientRect();
              return (
                rect.left >= 0 &&
                rect.right <= innerWidth &&
                el.scrollWidth <= el.clientWidth + 1
              );
            }),
          ),
        String(width) + name,
      ).toBe(true);
    }
  }
  await page.locator("#ride-search input[name=city]").fill("Lahore");
  await page.locator("#ride-search input[name=destination]").fill("Multan");
  await page.locator("#ride-search input[name=start]").fill("2030-02-01");
  await page.locator("#ride-search button").click();
  await expect(page.locator("#filters input[name=destination]")).toHaveValue(
    "Multan",
  );
  await expect(page.locator("#filters input[name=start]")).toHaveValue(
    "2030-02-01",
  );
  await page.goto("/home.html");
  await page.locator("#item-search input[name=q]").fill("Camera");
  await page.locator("#item-search input[name=city]").fill("Karachi");
  await page.locator("#item-search button").click();
  await expect(page.locator("#filters input[name=q]")).toHaveValue("Camera");
  await expect(page.locator("#filters input[name=city]")).toHaveValue(
    "Karachi",
  );
  expect(errors).toEqual([]);
});
