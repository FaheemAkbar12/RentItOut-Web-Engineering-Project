import "dotenv/config";
import { chromium, expect } from "@playwright/test";
import { clerkClient } from "@clerk/express";
import { randomUUID } from "node:crypto";
import db from "mongoose";
import { databaseOptions } from "../backend/database.mjs";
import { User } from "../backend/data.mjs";

const env = process.env;
if (
  env.NODE_ENV !== "development" ||
  !env.CLERK_SECRET_KEY?.startsWith("sk_test_") ||
  !env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") ||
  env.VITE_API_URL !== "http://localhost:5000"
)
  throw Error("Development settings required");
const email = "rent-" + randomUUID() + "+clerk_test@example.com";
const password = randomUUID() + "Q!4";
const origin = "http://localhost:8000/";
const { token } = await clerkClient.testingTokens.createTestingToken();
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "chrome" } : {},
);
let page;
let loginPinRequested = false;
async function freshPage() {
  const page = await browser.newPage();
  await page.route("https://" + env.VITE_CLERK_DOMAIN + "/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (
      url.pathname.includes("/sign_ins") &&
      route.request().postData()?.includes("strategy=email_code")
    )
      loginPinRequested = true;
    url.searchParams.set("__clerk_testing_token", token);
    return route.continue({ url: url.href });
  });
  return page;
}
let id;
try {
  for (const mode of ["signup", "login"]) {
    if (!page || process.argv.includes("--new-device"))
      page = await freshPage();
    await page.goto(origin + mode + ".html");
    await page
      .locator(
        mode === "signup"
          ? "input[name=emailAddress]"
          : "input[name=identifier]",
      )
      .fill(email);
    if (mode === "login") {
      await page.locator("input[name=password]").fill("Wrong-" + randomUUID());
      await page.locator(".auth-submit").click();
      await expect(page.locator("form [role=alert]")).toHaveText(
        "Incorrect email or password.",
      );
      console.log("Wrong password rejected");
    }
    await page.locator("input[name=password]").fill(password);
    if (mode === "signup") {
      await page.locator("input[name=fullName]").fill("Rent Test User");
      const confirm = page.locator("input[name=confirmPassword]");
      await confirm.fill("different");
      await page.locator(".auth-submit").click();
      await expect(page.locator("#signup-error")).toHaveText(
        "Passwords do not match.",
      );
      await confirm.fill(password);
    }
    const me = page
      .waitForResponse(
        (r) =>
          r.url() === env.VITE_API_URL + "/me" &&
          r.request().method() === "GET",
        { timeout: 35000 },
      )
      .catch(() => null);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    if (mode === "login") {
      await page.waitForURL(origin + "dashboard.html*", { timeout: 20000 });
      expect(loginPinRequested).toBe(false);
    }
    if (mode === "signup") {
      await page
        .locator('input[autocomplete="one-time-code"], input[data-index="0"]')
        .first()
        .pressSequentially("424242", { timeout: 18000 });
      await page.locator(".auth-submit").click();
    }
    const response = await me;
    expect(response?.status()).toBe(200);
    const profile = await response.json();
    expect(profile.name).toBe("Rent Test User");
    id ??= profile._id;
    expect(profile._id).toBe(id);
    await expect(page.locator("#logout")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("main")).toContainText(/bookings/i, {
      timeout: 15000,
    });
    console.log(mode, "profile verified");
    await page.locator("#logout").click();
    await page.waitForURL((url) => url.pathname === "/login.html");
    await expect(page.locator("input[name=identifier]")).toBeVisible({
      timeout: 15000,
    });
  }
} catch (error) {
  console.error(
    error.name,
    error.stack?.match(/auth-live.mjs:\d+/)?.[0],
    new URL(page.url()).pathname,
  );
  process.exitCode = 1;
} finally {
  await browser.close();
  const { data } = await clerkClient.users.getUserList({
    emailAddress: [email],
  });
  for (const user of data) {
    if (user.primaryEmailAddress?.emailAddress !== email) continue;
    try {
      await db.connect(env.MONGODB_URI, databaseOptions(env.MONGODB_URI));
      await User.deleteOne({ clerk: user.id });
      await clerkClient.users.deleteUser(user.id);
      console.log("Test account removed");
    } finally {
      await db.disconnect();
    }
  }
}
