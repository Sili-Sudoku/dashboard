import { expect, test } from "@playwright/test";

// A picture of each main page, at phone and desktop width, in both themes. The refactor must not change them.
// This is not part of `npm run test:e2e`: the pictures stay on this machine, and a font change would break them.

const PAGES = ["/", "/puzzles", "/p/demo-mixed", "/new", "/account", "/settings"];
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };

// No service worker (no "works offline" toast). The API is down on purpose, so the pages show the same state each time.
test.use({ serviceWorkers: "block" });

for (const [size, viewport] of Object.entries(SIZES)) {
    for (const theme of ["light", "dark"]) {
        test.describe(`${size} ${theme}`, () => {
            test.use({ viewport });
            test.beforeEach(async ({ page }) => {
                await page.addInitScript((t) => localStorage.setItem("cpr:theme", t), theme);
                await page.route("**/api/**", (r) => r.fulfill({ status: 503, body: "" }));
            });
            for (const route of PAGES) {
                test(route, async ({ page }) => {
                    await page.goto(route);
                    await page.waitForLoadState("networkidle");
                    const name = `${size}-${theme}${route === "/" ? "-home" : route.replace(/\//g, "-")}.png`;
                    // The solve timer and the animations change from run to run.
                    await expect(page).toHaveScreenshot(name, { mask: [page.locator(".pp-timer")] });
                });
            }
        });
    }
}
