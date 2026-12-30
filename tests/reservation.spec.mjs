import { test, expect } from "@playwright/test";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import db from "mongoose";
import { once } from "node:events";
import { createApp } from "../backend/app.mjs";
import { User, Listing, Booking, check } from "../backend/data.mjs";
import { realtime } from "../backend/realtime.mjs";
import { randomUUID } from "node:crypto";

test("two isolated browsers reserve, accept and view blocked dates", async ({
  browser,
}) => {
  test.setTimeout(180000);
  const repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const contexts = [];
  let live;
  try {
    await db.connect(repl.getUri());
    await Promise.all(Object.values(db.models).map((m) => m.init()));
    const [owner, guest] = await User.create(
      ["Owner", "Guest"].map((name) => ({ clerk: randomUUID(), name })),
    );
    const sessions = new Map([
      [randomUUID(), owner],
      [randomUUID(), guest],
    ]);
    const origins = ["http://127.0.0.1:8011"];
    const app = createApp(origins, (req, res, next) => {
      req.user = sessions.get(req.get("authorization")?.slice(7));
      check(req.user, 401);
      next();
    });
    const server = app.listen(8012, "127.0.0.1");
    await once(server, "listening");
    live = realtime(server, app, origins, async (token) => ({
      sub: sessions.get(token).clerk,
      sid: "isolated",
      exp: Date.now() / 1000 + 180,
    }));
    const listing = await Listing.create({
      owner: owner.id,
      kind: "item",
      title: "Camera",
      description: "Travel kit",
      price: 500,
      deposit: 100,
      city: "Karachi",
      area: "Central",
      category: "Photo",
      condition: "Good",
      policies: "Return with case",
    });
    const pages = [];
    for (const [token, user] of sessions) {
      const context = await browser.newContext({
        baseURL: origins[0],
        viewport: { width: user === guest ? 375 : 1280, height: 900 },
      });
      contexts.push(context);
      await context.route("https://**", (r) => r.abort());
      await context.addInitScript((t) => {
        window.Clerk = {
          session: { getToken: async () => t },
          addListener: () => {},
        };
      }, token);
      pages.push(await context.newPage());
    }
    const [a, b] = pages;
    async function checkDashboard(section) {
      for (const width of [320, 375, 430, 600, 768, 820, 1024, 1051, 1280]) {
        await a.setViewportSize({ width, height: 900 });
        expect(
          await a.evaluate(() => document.documentElement.scrollWidth),
          section + " " + width,
        ).toBeLessThanOrEqual(width);
        if (process.env.DASH_PREVIEW && [375, 768, 1280].includes(width))
          await a.screenshot({
            path: "test-results/" + section + width + ".png",
            fullPage: true,
          });
      }
    }
    await a.goto("/dashboard.html");
    await expect(a.locator("#count")).toHaveText("0");
    const day = (n) =>
      new Date(Date.now() + 86400000 * n).toISOString().slice(0, 10);
    await b.goto("/itemlisting.html?start=" + day(3) + "&end=" + day(5));
    await b.getByRole("link", { name: "Camera" }).click();
    await expect(b.getByLabel("First day")).toHaveValue(day(3));
    await expect(b.getByLabel("Return date")).toHaveValue(day(5));
    await b.getByText("Review price").click();
    await expect(b.locator("dialog")).toContainText("1,100");
    await b.locator('dialog [value="yes"]').click();
    await expect(b.locator("#rows")).toContainText("pending");
    await expect(a.locator("#count")).toHaveText("1");
    await a.reload();
    await a.getByText("Accept", { exact: true }).click();
    await a.locator('dialog [value="yes"]').click();
    await expect(a.locator("#rows")).toContainText("confirmed");
    await checkDashboard("bookings");
    await a.locator("#history [name=status]").selectOption("pending");
    await a.locator("#history button").click();
    await a.getByText("Clear filters").click();
    await expect(a.locator("#rows")).toContainText("confirmed");
    await b.reload();
    await expect(b.locator("#rows")).toContainText("confirmed");
    await b.locator(".dash-switch").selectOption("mine");
    await expect(b.locator("#rows")).toContainText("You have no listings yet.");
    await b.goto("/itemdetail.html?id=" + listing.id);
    const month = day(3).slice(0, 7);
    if (month !== new Date(Date.now() + 18000000).toISOString().slice(0, 7))
      await b.getByLabel("Next month").click();
    await expect(b.locator('[data-date="' + day(3) + '"]')).toBeDisabled();
    expect(await Booking.countDocuments()).toBe(1);
    await b.locator("#chat").click();
    await expect(b.locator("#send")).toBeVisible();
    await a.goto("/dashboard.html#messages");
    await a.locator("#rows a").first().click();
    await expect(a.locator("#presence")).toHaveText("Online", {
      timeout: 12000,
    });
    await b.locator("#send input").fill("Can I collect at noon?");
    await b.locator("#send button").click();
    await expect(a.locator("#thread")).toContainText("Can I collect at noon?");
    await expect(b.locator("#thread")).toContainText("Read");
    await a.goto("/addride.html");
    for (const [name, value] of Object.entries({
      title: "Coastal route",
      city: "Karachi",
      area: "Central",
      destination: "Hyderabad",
      dropoff: "Station",
      price: "400",
      departure: day(6) + "T10:00",
      arrival: day(6) + "T13:00",
      vehicle: "Sedan",
      seats: "3",
      amenities: "AC",
      description: "Morning ride",
    }))
      await a.locator('#edit [name="' + name + '"]').fill(value);
    await a.locator("#edit [type=submit]").click();
    await expect(a.locator("#rows")).toContainText("Coastal route");
    await checkDashboard("mine");
    await a.locator("#history [name=kind]").selectOption("ride");
    await a.locator("#history button").click();
    await expect(a.locator("#rows article")).toHaveCount(1);
    await expect(a.locator("#rows")).toContainText("Coastal route");
    await b.goto("/travel.html?quantity=2&q=Sedan&sort=soon");
    await b.getByRole("link", { name: "Coastal route" }).click();
    await expect(b.getByLabel("Seats", { exact: true })).toHaveValue("2");
    await b.getByText("Review price").click();
    await expect(b.locator("dialog")).toContainText("800");
    await b.locator('dialog [value="yes"]').click();
    const ride = b
      .locator("#rows article")
      .filter({ hasText: "Coastal route" });
    await expect(ride).toContainText("confirmed");
    expect((await Listing.findOne({ kind: "ride" })).available).toBe(1);
    await ride.getByText("Cancel", { exact: true }).click();
    await b.locator('dialog [value="yes"]').click();
    await expect(ride).toContainText("cancelled");
    expect((await Listing.findOne({ kind: "ride" })).available).toBe(3);
    await a.goto("/add.html");
    for (const [name, value] of Object.entries({
      title: "Camping tent",
      category: "Camping",
      condition: "Good",
      description: "Two person tent",
      city: "Lahore",
      area: "Central",
      price: "750",
      deposit: "200",
      policies: "Return dry",
    }))
      await a.locator('#edit [name="' + name + '"]').fill(value);
    await a.locator("#photo-input").setInputFiles("frontend/tent.webp");
    await a.locator("#edit [type=submit]").click();
    const tent = a.locator(".owned-link").filter({ hasText: "Camping tent" });
    await expect(tent.locator("img")).toBeVisible();
    await tent.locator("img").evaluate((img) => img.decode());
    await tent.click();
    await a.locator(".gallery img").evaluate((img) => img.decode());
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
    await live?.stream.close();
    await live?.io.close();
    await db.disconnect();
    await repl.stop();
  }
});
