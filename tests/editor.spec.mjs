import { test, expect } from "@playwright/test";
test("responsive listing forms, photo management and multipart submissions", async ({
  page,
}) => {
  test.setTimeout(90000);
  const id = "a".repeat(24),
    photoId = "b".repeat(24);
  const item = {
    title: "Camera kit",
    description: "Zoom lens",
    category: "Camera",
    condition: "Good",
    area: "DHA",
    city: "Lahore",
    deposit: "500",
    price: "2000",
    policies: "Return by noon",
  };
  const trip = {
    title: "Morning trip",
    description: "One stop",
    city: "Lahore",
    area: "DHA",
    destination: "Islamabad",
    dropoff: "Station",
    vehicle: "Sedan",
    amenities: "AC",
    price: "800",
    seats: "2",
    departure: "2099-01-02T10:00",
    arrival: "2099-01-02T15:00",
  };
  await page.addInitScript(() => {
    window.Clerk = {
      session: { getToken: async () => "test" },
      addListener: () => {},
    };
  });
  await page.route("https://**", (r) => r.abort());
  let listing, submission;
  await page.route("http://127.0.0.1:8012/**", async (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname;
    let json = [];
    if (path === "/me") json = { name: "Owner", _id: id };
    if (path === "/unread") json = { unread: 0 };
    if (path === "/stats")
      json = {
        received: 0,
        active: 0,
        completed: 0,
        listings: 0,
        bookings: 0,
        rides: 0,
        unread: 0,
      };
    if (path === "/listings/" + id) json = listing;
    if (
      ["POST", "PUT"].includes(req.method()) &&
      path.startsWith("/listings")
    ) {
      const data = await new Response(req.postDataBuffer(), {
        headers: { "content-type": req.headers()["content-type"] },
      }).formData();
      submission = {
        names: data.getAll("images").map((f) => f.name),
        removed: data.get("remove"),
        kind: data.get("kind"),
        method: req.method(),
      };
    }
    return r.fulfill({ json, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  for (const ride of [false, true]) {
    const url = ride ? "/addride.html" : "/add.html",
      kind = ride ? "ride" : "item",
      data = ride ? trip : item;
    await page.goto(url);
    for (const [key, value] of Object.entries(data))
      await page.locator("#edit [name=" + key + "]").fill(value);
    if (ride) {
      const arrival = page.locator("[name=arrival]");
      await arrival.fill("2099-01-02T09:00");
      expect(await arrival.evaluate((el) => el.checkValidity())).toBe(false);
      await arrival.fill(trip.arrival);
    } else {
      await page.locator("#edit [type=submit]").click();
      await expect(page.locator("#photo-error")).toContainText("at least one");
    }
    const input = page.locator("#photo-input");
    await input.setInputFiles("frontend/camera.webp");
    await input.setInputFiles("frontend/bike.webp");
    await input.setInputFiles(Array(5).fill("frontend/tent.webp"));
    await expect(page.locator("#photo-error")).toContainText("six");
    await expect(page.locator("#preview img")).toHaveCount(2);
    for (const width of [
      320, 375, 430, 600, 680, 681, 768, 820, 960, 961, 1024, 1280,
    ]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        kind + width,
      ).toBeLessThanOrEqual(width);
      if (process.env.EDITOR_PREVIEW && [375, 768, 1280].includes(width))
        await page.screenshot({
          path: "test-results/" + kind + width + ".png",
          fullPage: true,
        });
    }
    await page.locator("[data-remove]").first().click();
    await page.locator("#edit [type=submit]").click();
    await page.waitForURL("**/dashboard.html#mine");
    expect(submission).toEqual({
      names: ["bike.webp"],
      kind,
      removed: "",
      method: "POST",
    });
    listing = {
      ...data,
      ...(ride
        ? { departure: "2099-01-02T05:00:00Z", arrival: "2099-01-02T10:00:00Z" }
        : {}),
      kind,
      images: [{ _id: photoId, url: "/bike.webp" }],
    };
    await page.goto(url + "?id=" + id);
    await page.locator("[data-remove]").click();
    await page.locator("#undo-photo").click();
    await page.locator("[data-remove]").click();
    await input.setInputFiles("frontend/tent.webp");
    await page.locator("#edit [type=submit]").click();
    await page.waitForURL("**/dashboard.html#mine");
    expect(submission).toEqual({
      names: ["tent.webp"],
      kind,
      removed: photoId,
      method: "PUT",
    });
  }
});
