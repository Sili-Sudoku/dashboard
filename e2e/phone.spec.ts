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
                // The toasts no longer take taps. What is left: every page in landscape.
                test.fail(vp.name.startsWith("landscape"), "Known: tap targets are too small.");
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

        test("a puzzle: the keys are one compact block, as in SudokuPad, and stay at the bottom", async ({ page }) => {
            test.skip(vp.name.startsWith("landscape"), "Landscape has the side by side layout.");
            await page.goto("/p/classic-sudoku");
            const box = async (name: string | RegExp) =>
                (await page.getByRole("button", { name, exact: false }).first().boundingBox())!;
            const five = await box(/^5$/);
            const undo = await box(/^Undo/);
            const mode = await box(/^Corner/);
            expect(undo.x + undo.width, "Undo is left of the digits").toBeLessThanOrEqual(five.x);
            expect(mode.x, "the modes are right of the digits").toBeGreaterThanOrEqual(five.x + five.width);
            expect((await box(/^Erase/)).y, "Erase is under the digits").toBeGreaterThan(five.y);
            expect((await page.locator(".pp-solve").boundingBox())!.height, "the block is short").toBeLessThan(330);
            // The keys stay in place when the page scrolls.
            await page.locator(".app").evaluate((el) => el.scrollTo(0, el.scrollHeight));
            expect((await box(/^5$/)).y, "the digits stay at the bottom").toBeCloseTo(five.y, 0);
        });

        test("a puzzle: the page does not scroll, at any height", async ({ page }) => {
            test.skip(vp.name.startsWith("landscape"), "Landscape has the side by side layout.");
            await page.goto("/p/classic-sudoku");
            await expect(page.locator(".pp-solve")).toBeVisible();
            // The board takes the space that the keys leave. A phone has many heights, so try a few.
            for (const height of [640, 740, 830, 844, 932]) {
                await page.setViewportSize({ width: vp.width, height });
                await page.waitForTimeout(300);
                const extra = await page.locator(".app").evaluate((el) => el.scrollHeight - el.clientHeight);
                expect(extra, `scroll at ${vp.width}x${height}`).toBe(0);
            }
        });

        test("a puzzle: a change of input mode does not move any part of the keys", async ({ page }) => {
            test.skip(vp.name.startsWith("landscape"), "Landscape has the side by side layout.");
            await page.goto("/p/classic-sudoku");
            const parts = [".pp-solve", ".board-measure", ".pp-rules"];
            const place = () =>
                page.evaluate(
                    (selectors) =>
                        selectors.map((s) => JSON.stringify(document.querySelector(s)?.getBoundingClientRect())),
                    parts,
                );
            await expect(page.locator(".pp-solve")).toBeVisible();
            await page.waitForTimeout(300); // the board finds its size
            const before = await place();
            for (const mode of ["Pen", "Color", "Corner", "Center", "Digit"]) {
                await page.getByRole("button", { name: mode, exact: true }).tap();
                expect(await place(), `after ${mode}`).toEqual(before);
            }
        });

        test("a puzzle: the rules are one tap away, in the introduction", async ({ page }) => {
            test.skip(vp.name.startsWith("landscape"), "Landscape has the side by side layout.");
            await page.goto("/p/classic-sudoku");
            const bar = page.getByRole("button", { name: /Rules/ });
            const keys = (await page.getByRole("button", { name: /^5$/ }).boundingBox())!;
            expect((await bar.boundingBox())!.y, "the bar is on top of the keys").toBeLessThan(keys.y);
            await bar.tap();
            const intro = page.getByRole("dialog");
            await expect(intro).toBeVisible();
            await expect(intro.getByText(/Each row, column, and box/).first()).toBeVisible();
            await expect(intro.getByRole("button", { name: "Play" })).toHaveCount(0);
            await intro.getByRole("button", { name: "Close" }).tap();
            await expect(intro).toHaveCount(0);
        });

        test("a puzzle: the introduction opens with the puzzle, and the page does not scroll", async ({ page }) => {
            test.skip(vp.name.startsWith("landscape"), "Landscape has the side by side layout.");
            await page.addInitScript(() =>
                localStorage.setItem("cpr:settings", '{"v":1,"data":{"showPuzzleIntro":true,"playHintSeen":true}}'),
            );
            await page.goto("/p/classic-sudoku");
            const intro = page.getByRole("dialog");
            await expect(intro).toBeVisible();
            await expect(intro.getByRole("button", { name: "Play" })).toBeVisible();
            await intro.getByRole("button", { name: "Play" }).tap();
            await expect(intro).toHaveCount(0);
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
