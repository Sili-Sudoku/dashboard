import { expect, test } from "@playwright/test";

import { inspect } from "./controls.ts";

// Phone ergonomics: the primary control is in the thumb zone, nothing covers a control, and every tap target is
// at least 44 by 44 CSS pixels (WCAG 2.2 criterion 2.5.8 sets 24 by 24 as the absolute minimum). The rules hold
// in portrait and in landscape, at the widths 320 to 430 px.

const PORTRAIT = [320, 390, 430].map((w) => ({ name: `portrait ${w}`, width: w, height: Math.round(w * 2.1) }));
const LANDSCAPE = [320, 390, 430].map((h) => ({ name: `landscape ${h}`, width: Math.round(h * 2.1), height: h }));
const VIEWPORTS = [...PORTRAIT, ...LANDSCAPE];

const ROUTES = ["/", "/puzzles", "/p/classic-sudoku", "/new", "/settings", "/login"];

for (const vp of VIEWPORTS) {
    test.describe(vp.name, () => {
        test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true });

        for (const route of ROUTES) {
            test(`${route}: no control is covered or too small`, async ({ page }) => {
                // The toasts no longer take taps. What is left: the landing page, and every page in landscape.
                test.fail(vp.name.startsWith("landscape") || route === "/", "Known: tap targets are too small.");
                await page.goto(route);
                // First visit: the toasts are on screen, as they are for a new user.
                await expect(page.getByText("The app now works offline.")).toBeVisible({ timeout: 15_000 });
                const { covered, small } = await inspect(page);
                expect.soft(covered, "covered controls").toEqual([]);
                expect.soft(small, "controls under 44 by 44").toEqual([]);
            });
        }

        test("a puzzle: the toasts of a first game do not cover a control", async ({ page }) => {
            await page.goto("/p/classic-sudoku");
            await expect(page.getByText("The app now works offline.")).toBeVisible({ timeout: 15_000 });
            // A digit key with no cell selected shows the hint toast, next to the offline toast.
            await page.getByRole("button", { name: "1", exact: true }).tap();
            await expect(page.getByText(/Click a cell, then press a digit/)).toBeVisible();
            const { covered } = await inspect(page);
            expect(covered, "covered controls").toEqual([]);
        });

        test("a puzzle: the digit keys are in the thumb zone, without scrolling", async ({ page }) => {
            test.fail(vp.name.startsWith("landscape"), "Known: in landscape the keypad is below the fold.");
            await page.goto("/p/classic-sudoku");
            const keys = page.getByRole("button", { name: /^[1-9]$/ });
            await expect(keys).toHaveCount(9);
            for (const key of await keys.all()) {
                const box = (await key.boundingBox())!;
                // The thumb zone is the lower half of the screen. The key must be there, and fully on screen.
                expect(box.y + box.height / 2, `key ${await key.textContent()} is in the lower half`).toBeGreaterThan(
                    vp.height / 2,
                );
                expect(box.y + box.height, "key is above the bottom edge").toBeLessThanOrEqual(vp.height);
                expect(box.x + box.width, "key is inside the right edge").toBeLessThanOrEqual(vp.width);
            }
        });
    });
}
