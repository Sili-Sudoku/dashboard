import { expect, test } from "@playwright/test";

// A picture of each main page, at phone and desktop width, in both themes. The refactor must not change them.
// This is not part of `npm run test:e2e`: the pictures stay on this machine, and a font change would break them.

const PAGES = ["/", "/puzzles", "/p/demo-mixed", "/new", "/account", "/settings"];
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };

// No service worker (no "works offline" toast). The API is down on purpose, so the pages show the same state each time.
test.use({ serviceWorkers: "block" });

// The default palette is in both themes. The classic palette (a plain look) is in the light theme only.
// The classic pictures were recorded after Phase 3, so they guard the later phases only.
const LOOKS = [
    { palette: "coffee", theme: "light", prefix: "" },
    { palette: "coffee", theme: "dark", prefix: "" },
    { palette: "classic", theme: "light", prefix: "classic-" },
];

for (const [size, viewport] of Object.entries(SIZES)) {
    for (const { palette, theme, prefix } of LOOKS) {
        test.describe(`${size} ${prefix}${theme}`, () => {
            test.use({ viewport });
            test.beforeEach(async ({ page }) => {
                await page.addInitScript(
                    ([t, pal]) => {
                        localStorage.setItem("cpr:theme", t);
                        localStorage.setItem("cpr:palette", pal);
                    },
                    [theme, palette],
                );
                await page.route("**/api/**", (r) => r.fulfill({ status: 503, body: "" }));
            });
            for (const route of PAGES) {
                test(route, async ({ page }) => {
                    await page.goto(route);
                    await page.waitForLoadState("networkidle");
                    const name = `${size}-${prefix}${theme}${route === "/" ? "-home" : route.replace(/\//g, "-")}.png`;
                    // The solve timer and the animations change from run to run.
                    await expect(page).toHaveScreenshot(name, { mask: [page.locator(".pp-timer")] });
                });
            }
        });
    }
}
