import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "chrome" } : {},
);
try {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 568 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await page.goto("http://localhost:8000/login.html");
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [667, 375],
    [760, 1024],
    [768, 1024],
    [844, 390],
    [820, 1180],
    [1024, 768],
    [1280, 800],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const reduced = width === 360;
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    for (const [step, mode] of ["login", "signup", "login"].entries()) {
      await expect(page.locator(".auth-google")).toBeVisible({
        timeout: 15000,
      });
      await expect(page.locator(".auth-root")).toHaveCSS("opacity", "1");
      if (width <= 760 && height <= 480)
        await expect(page.locator(".story:visible")).toHaveCount(0);
      else
        await expect(page.locator(".story:visible")).toHaveCSS("opacity", "1");
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {})),
        );
      });
      expect(await page.locator("body").getAttribute("data-page")).toBe(mode);
      const problems = await page.evaluate(() => {
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth)
          issues.push("overflow");
        for (const selector of [
          "#theme",
          ".brand",
          "input[name=password]",
          ...(document.body.dataset.page === "signup"
            ? ["input[name=fullName]", "input[name=confirmPassword]"]
            : []),
          ".auth-submit",
          ".auth-google",
          ".auth-switch",
        ]) {
          const el = document.querySelector(selector);
          el.scrollIntoView({ block: "center" });
          const r = el.getBoundingClientRect();
          if (
            r.left < 0 ||
            r.right > innerWidth ||
            !el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            )
          )
            issues.push(selector);
        }
        return issues;
      });
      if (problems.length) console.log(width, mode, problems);
      expect(problems).toEqual([]);
      if (
        process.env.AUTH_SCREENSHOTS &&
        mode === "signup" &&
        [320, 768, 844].includes(width)
      )
        await page.screenshot({
          path: "test-results/responsive-" + width + ".png",
          fullPage: true,
          animations: "disabled",
        });
      if (step === 2) break;
      await page.locator(".auth-switch").tap();
      if (reduced)
        expect(
          await page
            .locator(".visual")
            .evaluate((el) => el.getAnimations().length),
        ).toBe(0);
      await expect(
        page.locator(
          mode === "login"
            ? "input[name=emailAddress]"
            : "input[name=identifier]",
        ),
      ).toBeVisible();
    }
    console.log(width, height, "passed");
  }
  expect(errors).toEqual([]);
} finally {
  await browser.close();
}
