import { expect, test, type Page } from "@playwright/test";
import lzString from "lz-string";

import { inspect } from "./controls.ts";

// After an action that changes data, the user must see what happened and where the result is.
//  - The message names the result, for example the title of the imported puzzle.
//  - The result is easy to find: first in its list, or the user is taken to it, or it is marked.
//  - A failure says what failed and why, and names the item.
//  - The message stays long enough to read, and it covers no control.
// Only actions that work without the API are covered here: sign in, publish and delete on the server are not.

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const SOLUTION = "123456456123231564564231312645645312";

/** A small valid SudokuPad puzzle (6x6) with the given title, in the compact format. */
const scl = (title: string): string => {
    const boxes: string[] = [];
    for (let br = 0; br < 3; br++) {
        for (let bc = 0; bc < 2; bc++) {
            const cells: string[] = [];
            for (let r = 2 * br; r < 2 * br + 2; r++)
                for (let c = 3 * bc; c < 3 * bc + 3; c++) cells.push(`[${r},${c}]`);
            boxes.push(`[${cells.join(",")}]`);
        }
    }
    const rows = Array.from({ length: 6 }, () => "[,,,,,]").join(",");
    const compact = `{id:'e2e_${title}',ca:[{v:'title: ${title}'},{v:'solution: ${SOLUTION}'}],ce:[${rows}],re:[${boxes.join(",")}]}`;
    return `scl${lzString.compressToBase64(compact)}`;
};

const importFromSudokuPad = async (page: Page, pasted: string) => {
    await page.getByRole("button", { name: "Import from SudokuPad" }).tap();
    await page.getByRole("dialog").locator("textarea").fill(pasted);
    await page.getByRole("dialog").getByRole("button", { name: "Import", exact: true }).tap();
};

/** The visible toasts: the message, and the time it stays in ms (the timer bar has the same duration). */
const toasts = (page: Page) =>
    page.locator(".toast").evaluateAll((els) =>
        els.map((e) => ({
            text: e.querySelector(".toast-message")?.textContent ?? "",
            ms: parseFloat(e.querySelector<HTMLElement>(".toast-timer")?.style.animationDuration ?? "0"),
        })),
    );

/** A message is readable if it stays at least 1.5 s plus 60 ms for each character. */
const readable = (t: { text: string; ms: number }) =>
    expect.soft(t.ms, `"${t.text}" stays long enough`).toBeGreaterThanOrEqual(1500 + 60 * t.text.length);

test("import: the message names the puzzle", async ({ page }) => {
    test.fail(true, "Known: the import message does not name the puzzle.");
    await page.goto("/puzzles");
    await importFromSudokuPad(page, scl("Moonlit Garden"));
    const status = page.locator(".toast").first();
    await expect(status).toBeVisible();
    expect.soft(await status.textContent(), "the message names the imported puzzle").toContain("Moonlit Garden");
    for (const t of await toasts(page)) readable(t);
    expect.soft((await inspect(page)).covered, "the message covers a control").toEqual([]);
});

test("import: the new puzzle is first in the list, the user is taken to it, or it is marked", async ({ page }) => {
    test.fail(true, "Known: the new puzzle is not first, opened or marked.");
    await page.goto("/puzzles");
    await importFromSudokuPad(page, scl("Aardvark Alley"));
    await expect(page.getByRole("link", { name: "Aardvark Alley" })).toBeVisible();
    await importFromSudokuPad(page, scl("Zebra Zone"));
    const card = page.getByRole("link", { name: "Zebra Zone" });
    await expect(card).toBeVisible();
    const items = page.locator(".puzzles-imported-list > li");
    const first = (await items.first().textContent()) ?? "";
    const taken = /\/i\//.test(page.url());
    const marked = /\bnew\b|just imported/i.test((await items.filter({ has: card }).textContent()) ?? "");
    expect(first.includes("Zebra Zone") || taken || marked, "the new puzzle is first, opened or marked").toBe(true);
});

test("import fails: the message says what failed and why, and names the item", async ({ page }) => {
    test.fail(true, "Known: the import failure message does not name the item.");
    await page.goto("/puzzles");
    const pasted = "scl-broken-puzzle-data";
    await importFromSudokuPad(page, pasted);
    const status = page.locator(".toast").first();
    await expect(status).toBeVisible();
    const text = (await status.textContent()) ?? "";
    expect.soft(text, "says what failed").toMatch(/import/i);
    expect.soft(text.replace(/^.*?failed:?/i, "").trim().length, "gives a reason").toBeGreaterThan(15);
    expect.soft(text, "names the item that failed").toContain(pasted.slice(0, 12));
    for (const t of await toasts(page)) readable(t);
});

test("check: the message stays long enough to read, and covers no control", async ({ page }) => {
    test.fail(true, "Known: the check message is too short, and it covers a control.");
    await page.goto("/p/classic-sudoku");
    // The empty cell at row 1, column 3 has the solution 4. A 9 is wrong.
    const nine = page.getByRole("button", { name: "9", exact: true });
    await expect(nine).toBeVisible();
    await page.touchscreen.tap(118, 92);
    await nine.tap();
    await page.getByRole("button", { name: /Check/ }).tap();
    const wrong = page.locator(".toast", { hasText: /wrong/ });
    await expect(wrong).toBeVisible();
    for (const t of await toasts(page)) readable(t);
    expect.soft((await inspect(page)).covered, "the message covers a control").toEqual([]);
});

// After an action the app offers the most likely next step. The offer must be easy to reach, and it must stay
// until the user acts or leaves the page. A toast ends after a few seconds, so the offer must outlive it.
const TOAST_MAX_MS = 8000;

/** Where an offer for an import must be: in the message itself, or in the import section (not elsewhere on the page). */
const importArea = (page: Page) => page.locator('.toast, section[aria-label="Your SudokuPad puzzles"]');

/** The offer must be big enough to tap, uncovered, and still there after every toast has ended. */
const expectOfferStays = async (page: Page, offer: ReturnType<Page["getByRole"]>) => {
    await expect(offer, "the next step is offered").toBeVisible();
    const box = await offer.boundingBox();
    expect
        .soft(Math.min(box?.width ?? 0, box?.height ?? 0), "the offer is at least 44 px in each direction")
        .toBeGreaterThanOrEqual(44);
    expect.soft((await inspect(page)).covered, "something covers a control").toEqual([]);
    await expect(page.locator(".toast"), "the toasts are gone").toHaveCount(0, { timeout: TOAST_MAX_MS + 2000 });
    await expect(offer, "the offer stays after the toasts end").toBeVisible();
};

test("import: a button opens the puzzle, and it stays", async ({ page }) => {
    test.fail(true, "Known: no button opens the puzzle after an import.");
    await page.goto("/puzzles");
    await importFromSudokuPad(page, scl("Moonlit Garden"));
    // Not the title link of the card: that link is always there, and nothing says that it is the new puzzle.
    const open = page
        .getByRole("button", { name: /open|play|solve|start/i })
        .or(page.getByRole("link", { name: /^(open|play|solve|start)\b/i }));
    await expectOfferStays(page, open.first());
    await open.first().tap();
    await expect(page).toHaveURL(/\/i\//);
});

test("import fails: a button offers to try again, and it stays", async ({ page }) => {
    test.fail(true, "Known: no button offers a retry after a failed import.");
    await page.goto("/puzzles");
    await importFromSudokuPad(page, "scl-broken-puzzle-data");
    const again = importArea(page).getByRole("button", { name: /try again|paste again|retry/i });
    await expectOfferStays(page, again.first());
});
