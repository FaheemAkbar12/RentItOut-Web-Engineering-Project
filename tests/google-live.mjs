import { chromium, expect } from "@playwright/test";

const origin = "http://localhost:8000";
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "chrome" } : {},
);
try {
  for (const mode of ["signup", "login"]) {
    const page = await browser.newPage();
    const entry = origin + "/" + mode + ".html";
    try {
      const other = mode === "signup" ? "login" : "signup";
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.name));
      await page.goto(origin + "/" + other + ".html");
      const before = await page.evaluate(() => performance.timeOrigin);
      await page.locator(".auth-switch").click();
      await expect(page).toHaveURL(entry);
      await expect(
        page.locator(
          "input[name=" +
            (mode === "signup" ? "emailAddress" : "identifier") +
            "]",
        ),
      ).toBeVisible();
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(before);
      expect(errors).toEqual([]);
      const [request] = await Promise.all([
        page.waitForRequest(
          (r) =>
            r.method() === "POST" &&
            r.postData()?.includes("strategy=oauth_google"),
        ),
        page.getByRole("button", { name: /Continue with Google/i }).click(),
      ]);
      const params = new URLSearchParams(request.postData());
      const callback = new URL(params.get("redirect_url"));
      const destination = new URL(params.get("action_complete_redirect_url"));
      expect(callback.origin + callback.pathname).toBe(entry);
      expect(callback.hash.split("?")[0]).toBe("#/sso-callback");
      expect(destination.origin + destination.pathname).toBe(
        origin + "/dashboard.html",
      );
      await page.waitForURL(
        (url) => url.origin === "https://accounts.google.com",
      );
      await expect(page.locator("h1").first()).toHaveText(
        /sign in|choose an account/i,
        {
          timeout: 10000,
        },
      );
      console.log(mode, "Google sign-in screen and callback URLs verified");
    } catch (error) {
      // Avoid logging OAuth URLs, which can include session state.
      console.error(
        mode,
        error.name,
        error.stack?.match(/google-live.mjs:\d+/)?.[0],
      );
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
