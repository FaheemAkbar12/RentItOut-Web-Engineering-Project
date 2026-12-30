import { test, expect } from "@playwright/test";
test("Travel Buddy route search, overnight rides and responsive cards", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://**", (r) => r.abort());
  const ride = {
    _id: "1".repeat(24),
    title: "Coastal express",
    city: "Karachi",
    destination: "Hyderabad",
    area: "Gulshan-e-Iqbal",
    dropoff: "Auto Bahn Road",
    vehicle: "Sedan",
    amenities: "Air conditioning",
    price: 1200,
    available: 3,
    departure: "2031-09-12T03:00:00Z",
    arrival: "2031-09-12T07:30:00Z",
  };
  let params;
  await page.route("http://127.0.0.1:8012/**", (r) => {
    const url = new URL(r.request().url());
    if (url.pathname === "/listings") params = url.searchParams;
    return r.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json:
        url.pathname === "/listings"
          ? {
              rows: [
                ride,
                {
                  ...ride,
                  _id: "2".repeat(24),
                  title: "Night ride",
                  departure: "2031-09-12T17:00:00Z",
                  arrival: "2031-09-12T22:00:00Z",
                },
              ],
              total: 2,
            }
          : [],
    });
  });
  await page.goto("/travel.html");
  const tickets = page.locator(".ride-ticket");
  await expect(tickets.first()).toContainText("4h 30m");
  await expect(tickets.last()).toContainText("13 Sept");
  for (const width of [
    320, 375, 390, 393, 430, 540, 600, 700, 760, 768, 820, 900, 1024, 1051,
    1151, 1280, 1440,
  ]) {
    await page.setViewportSize({ width, height: 950 });
    if (process.env.TRAVEL_PREVIEW && [375, 768, 1440].includes(width))
      await page.screenshot({ path: "test-results/travel" + width + ".png" });
    for (let i = 0; i < 2; i++) {
      await page.locator("#filter-toggle").click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        String(width),
      ).toBeLessThanOrEqual(width);
    }
  }
  await page.locator("[data-route]").first().click();
  await page.locator("#swap").click();
  await expect(page.locator("[name=city]")).toHaveValue("Lahore");
  await page.locator("[name=quantity]").fill("2");
  await page.locator("#filter-toggle").click();
  await page.locator("#more-filters [name=q]").fill("Sedan");
  await page.locator("[name=sort]").selectOption("low");
  await expect.poll(() => params.get("q")).toBe("Sedan");
  expect(params.get("sort")).toBe("low");
  expect(params.get("destination")).toBe("Islamabad");
  await expect(tickets.first().locator("a")).toHaveAttribute(
    "href",
    /quantity=2/,
  );
  expect(errors).toEqual([]);
});
