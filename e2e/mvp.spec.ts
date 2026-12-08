import { expect, test, type Browser, type Page } from "@playwright/test";

import { miniSudoku } from "../src/engine/puzzles/mini_sudoku.ts";
import { encodePuzzle } from "../src/engine/runtime/serialization.ts";

// One test for each phase of the MVP, in order, and one with the API blocked. They share one API and
// run one after the other: each phase uses what the one before made.
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36).slice(-6);
const maker = `maker_${run}`;
const ann = `ann_${run}`;
const bob = `bob_${run}`;
const password = "correct horse battery";
const title = `E2E puzzle ${run}`;

// The editor is in JSON mode and the first-visit hint is off, so the tests do not depend on them.
const SETTINGS = JSON.stringify({ v: 1, data: { authorEditorMode: "json", playHintSeen: true } });

const newUser = async (browser: Browser): Promise<Page> => {
    const context = await browser.newContext();
    await context.addInitScript((value) => {
        if (!localStorage.getItem("cpr:settings")) localStorage.setItem("cpr:settings", value);
    }, SETTINGS);
    return context.newPage();
};

const signUp = async (page: Page, name: string) => {
    await page.goto("/signup");
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveAttribute("title", name);
};

const logIn = async (page: Page, name: string) => {
    await page.goto("/login");
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveAttribute("title", name);
};

const solveMini = async (page: Page) => {
    const board = page.locator(".play .board");
    await expect(board).toBeVisible();
    await board.focus();
    const givens = miniSudoku.givens ?? {};
    const solution = miniSudoku.solution as Record<string, number>;
    for (let row = 1; row <= 4; row++) {
        for (let col = 1; col <= 4; col++) {
            const cell = `r${row}c${col}`;
            if (!(cell in givens)) await page.keyboard.press(String(solution[cell]));
            if (col < 4) await page.keyboard.press("ArrowRight");
        }
        if (row < 4) for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
        if (row < 4) await page.keyboard.press("ArrowDown");
    }
    await expect(page.getByRole("dialog", { name: "Solved!" })).toBeVisible();
};

let puzzleId = "";

test("phase 1: sign up, stay signed in after a reload, sign out, sign in again", async ({ browser }) => {
    const page = await newUser(browser);
    await signUp(page, maker);
    await page.reload();
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveAttribute("title", maker);
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await logIn(page, maker);
    await page.close();
});

test("phase 2: publish from the author tool, find it in Browse, open it signed out", async ({ browser }) => {
    const page = await newUser(browser);
    await logIn(page, maker);
    await page.goto("/new");
    await page
        .getByRole("textbox")
        .first()
        .fill(JSON.stringify({ ...miniSudoku, metadata: { ...miniSudoku.metadata, title } }));
    await page.getByRole("button", { name: /publish…/i }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Published" })).toBeVisible({ timeout: 30_000 });
    const link = (await page.locator(".publish-link").innerText()).trim();
    puzzleId = link.split("/p/")[1]!;
    expect(puzzleId).toHaveLength(16);
    await page.close();

    // A visitor who never signed in finds and opens it.
    const visitor = await newUser(browser);
    await visitor.goto("/puzzles");
    await visitor.getByRole("link", { name: title }).click();
    await expect(visitor).toHaveURL(new RegExp(`/p/${puzzleId}$`));
    await expect(visitor.locator(".play .board")).toBeVisible();
    await visitor.close();
});

test("phase 3: rate, set the felt difficulty, comment as text, sort by top rated", async ({ browser }) => {
    const page = await newUser(browser);
    await signUp(page, ann);
    await page.goto(`/p/${puzzleId}`);
    await page.getByRole("button", { name: "Puzzle actions" }).click();
    await page.getByRole("menuitem", { name: /ratings and comments/i }).click();
    const lane = page.getByRole("region", { name: "Ratings and comments" });
    await lane.getByRole("group", { name: "Quality" }).getByRole("button", { name: "5 of 5" }).click();
    await lane.getByRole("group", { name: "Felt difficulty" }).getByRole("button", { name: "2 of 5" }).click();
    await expect(lane.getByText("5 of 5 stars from 1 person.")).toBeVisible();
    await expect(lane.getByText("Felt difficulty: 2 of 5.")).toBeVisible();

    await lane.getByLabel(/Add a comment/).fill("Lovely <b>start</b>");
    await lane.getByRole("button", { name: "Post comment" }).click();
    await expect(lane.getByText("Lovely <b>start</b>")).toBeVisible(); // shown as typed, not as markup
    await expect(lane.locator(".fb-text b")).toHaveCount(0);

    await page.goto("/puzzles");
    await page.getByRole("button", { name: "Sort puzzles" }).click();
    await page.getByRole("menuitem", { name: "Top rated" }).click();
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    // The database keeps puzzles from earlier runs, so look at the card of this run's puzzle only.
    const card = page.locator(".puzzle-card").filter({ has: page.getByRole("link", { name: title }) });
    await expect(card.getByText("★ 5 (1)")).toBeVisible();
    await page.close();
});

test("phase 4: sync is off until turned on; a synced solve shows on another device", async ({ browser }) => {
    const page = await newUser(browser);
    await logIn(page, ann);
    await page.goto("/settings");
    const box = page.getByRole("checkbox", { name: /sync my solve history/i });
    await expect(box).not.toBeChecked();
    await box.check();

    await page.goto(`/p/${puzzleId}`);
    await solveMini(page);
    await page.goto("/history");
    await expect(page.getByRole("link", { name: title })).toBeVisible({ timeout: 15_000 });
    await page.close();

    // A second browser has no local data, so the row can only come from the server.
    const other = await newUser(browser);
    await logIn(other, ann);
    await other.goto("/history");
    await expect(other.getByRole("link", { name: title })).toBeVisible();
    await other.close();
});

test("phase 5: bio, profile, follow, and the Following tab", async ({ browser }) => {
    const owner = await newUser(browser);
    await logIn(owner, maker);
    await owner.goto("/account");
    await owner.getByLabel(/About you/).fill("I set tiny puzzles.");
    await owner.getByRole("button", { name: "Save bio" }).click();
    await expect(owner.getByText("Bio saved.").first()).toBeVisible();
    await owner.close();

    const page = await newUser(browser);
    await signUp(page, bob);
    await page.goto(`/p/${puzzleId}`);
    await page.getByRole("button", { name: "Puzzle actions" }).click();
    await page.getByRole("menuitem", { name: `Creator: ${maker}` }).click();
    await expect(page).toHaveURL(new RegExp(`/u/${maker}$`));
    await expect(page.getByText("I set tiny puzzles.")).toBeVisible();
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();

    await page.goto("/puzzles");
    await page.getByRole("button", { name: "Following" }).click();
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await page.close();
});

test("with the API blocked: solve, author, import and open a /p/<blob> link", async ({ browser }) => {
    const page = await newUser(browser);
    await page.route("**/api/**", (route) => route.abort());
    await page.goto("/p/mini-sudoku");
    await solveMini(page);

    await page.goto(`/p/${encodePuzzle(miniSudoku)}`);
    await expect(page.locator(".play .board")).toBeVisible();

    await page.goto("/puzzles");
    await expect(page.getByText(/cannot reach the server/i)).toBeVisible();
    await expect(page.locator("a.puzzle-card").first()).toBeVisible(); // the bundled puzzles stay

    await page.goto("/new");
    const editor = page.getByRole("textbox").first();
    await editor.fill(JSON.stringify(miniSudoku));
    await expect(page.getByRole("button", { name: /check uniqueness/i })).toBeEnabled();
    await page.getByRole("button", { name: /publish…/i }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /cannot reach the server/i })).toBeVisible();
    await expect(editor).toHaveValue(/mini-sudoku/);
    await page.close();
});
