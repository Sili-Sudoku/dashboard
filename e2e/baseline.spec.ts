import { expect, test } from "@playwright/test";

import { importFromSudokuPad, scl } from "./controls.ts";

// A picture of each main page, at phone and desktop width, in both themes. The refactor must not change them.
// This is not part of `npm run test:e2e`: the pictures stay on this machine, and a font change would break them.

const PAGES = ["/", "/puzzles", "/p/demo-mixed", "/new", "/account", "/settings"];
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };

// No service worker (no "works offline" toast). The API is down on purpose, so the pages show the same state each time.
test.use({ serviceWorkers: "block" });

// The default palette is in both themes. The classic palette (a plain look) is in the light theme only.
// The classic pictures were recorded after Phase 3, so they guard the later phases only.
// A community list with fixed data. It has a title only, a setter and a publisher, ratings, and tags, so each card variant shows.
const COMMUNITY = {
    items: [
        {
            id: "mock-aaaa",
            title: "Moonlit Garden",
            author: "Ada",
            owner: "ada",
            tags: ["classic", "gentle"],
            variants: ["thermo", "killer"],
            createdAt: "2026-03-01T12:00:00Z",
            ratingCount: 12,
            rating: 4.5,
            difficulty: "easy",
            difficultyCount: 3,
            feltDifficulty: 2,
        },
        {
            id: "mock-bbbb",
            title: "",
            owner: "bo",
            tags: [],
            variants: ["arrow"],
            createdAt: "2026-03-02T12:00:00Z",
            ratingCount: 0,
            rating: 0,
            difficultyCount: 0,
            feltDifficulty: 0,
        },
        {
            id: "mock-cccc",
            title: "A title that is long enough to be cut with three dots at the end of the first line",
            tags: ["a-long-tag-name", "another-tag"],
            variants: [],
            owner: null,
            createdAt: "2026-03-03T12:00:00Z",
            ratingCount: 1,
            rating: 3,
            difficultyCount: 0,
            feltDifficulty: 0,
        },
    ],
    nextCursor: "",
};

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
            // The three kinds of puzzle card on one page: the community cards (mocked), the imported cards, and the bundled cards.
            test("/puzzles with cards", async ({ page }) => {
                // The shell scrolls inside itself, so a tall window shows all three lists in one picture.
                await page.setViewportSize({ width: viewport.width, height: 2600 });
                await page.route("**/api/v1/puzzles?*", (r) => r.fulfill({ json: COMMUNITY }));
                await page.goto("/puzzles");
                await importFromSudokuPad(page, scl("Moonlit Garden"), "click");
                await importFromSudokuPad(page, scl("Zebra Zone"), "click");
                await expect(page.getByRole("link", { name: "Zebra Zone" })).toBeVisible();
                await expect(page.getByRole("link", { name: "Moonlit Garden" }).first()).toBeVisible();
                await page.waitForLoadState("networkidle");
                // The messages of the import end after a few seconds. Wait, so that none is in the picture.
                await expect(page.locator(".toast")).toHaveCount(0, { timeout: 15000 });
                const name = `${size}-${prefix}${theme}-puzzles-cards.png`;
                await expect(page).toHaveScreenshot(name);
            });
        });
    }
}
