import { test, expect } from "@playwright/test";
test("rental previews, responsive filters, sorting and pagination", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://**", (r) => r.abort());
  const items = ["camera", "bike", "tent", "drill"].map((photo, i) => ({
    _id: String(i + 1).padStart(24, "0"),
    title: [
      "Mirrorless camera kit",
      "Mountain bike",
      "Four-person camping tent",
      "Cordless drill set",
    ][i],
    category: ["Photography", "Cycling", "Camping", "Tools"][i],
    price: [2200, 750, 1800, 500][i],
    area: "Gulberg",
    city: "Lahore",
    condition: "Good",
    deposit: i ? 0 : 3000,
    images: [{ url: "/" + photo + ".webp" }],
  }));
  let params;
  await page.route("http://127.0.0.1:8012/**", (route) => {
    const url = new URL(route.request().url());
    let json = [{ name: "Photography" }];
    if (url.pathname === "/listings") {
      params = url.searchParams;
      const empty = params.get("q") === "unlisted";
      const rows = empty
        ? []
        : params.has("page")
          ? [{ ...items[0], images: [], title: "No photo" }]
          : items;
      json = { rows, total: empty ? 0 : 13 };
    }
    return route.fulfill({
      json,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("/itemlisting.html");
  await expect(page.locator(".rental-card")).toHaveCount(4);
  await expect(page.locator(".rental-card a").first()).toHaveAttribute(
    "href",
    /itemdetail.html\?id=/,
  );
  await page.locator("#filter-toggle").click();
  for (const width of [
    320, 375, 430, 520, 600, 760, 768, 820, 912, 1024, 1280, 1440,
  ]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width),
    ).toBeLessThanOrEqual(width);
    expect(
      await page
        .locator("#filters input,.rental-card,.quick-rent button")
        .evaluateAll((elements) =>
          elements.every((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left >= 0 &&
              r.right <= innerWidth &&
              el.scrollWidth <= el.clientWidth + 1
            );
          }),
        ),
      String(width),
    ).toBe(true);
    if (process.env.RENTAL_PREVIEW && [375, 768, 1440].includes(width))
      await page.screenshot({
        path: "test-results/rentals-" + width + ".png",
        fullPage: true,
      });
  }
  await page.locator("[name=min]").fill("500");
  await page.locator("[name=max]").fill("100");
  await expect(page.locator("#rental-warning")).toContainText("Maximum");
  await page.locator("[name=max]").fill("2500");
  await page.locator("[name=start]").fill("2099-06-12");
  await page.locator("[name=end]").fill("2099-06-10");
  await expect(page.locator("#rental-warning")).toContainText("Return date");
  await page.locator("[name=end]").fill("2099-06-14");
  await page.locator("[name=sort]").selectOption("low");
  await expect.poll(() => params.get("sort")).toBe("low");
  expect(params.get("end")).toBe("2099-06-14");
  await page.reload();
  await expect(page.locator("[name=min]")).toHaveValue("500");
  await page.getByText("Clear all", { exact: true }).click();
  await page.getByText("Cameras", { exact: true }).click();
  await expect.poll(() => params.get("q")).toBe("camera");
  expect(params.has("min")).toBe(false);
  await page.locator("[data-page-to='2']").click();
  await expect(page.locator(".rental-card a")).toHaveText(["No photo"]);
  await page.locator("[name=q]").fill("unlisted");
  await page.locator(".rental-submit").click();
  await expect(page.getByText("No matching rentals")).toBeVisible();
  await page.getByText("Clear filters").click();
  await expect(page.locator(".rental-card")).toHaveCount(4);
  expect(errors).toEqual([]);
});
