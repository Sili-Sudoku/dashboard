import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("/puzzles keeps the tab bar and the page height when the list comes back empty, and in every tab", async ({
    page,
}) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/api/v1/puzzles?*", async (r) => {
        await gate;
        await r.fulfill({ json: { items: [], hasMore: false } });
    });
    await page.goto("/puzzles");
    const bar = page.getByRole("group", { name: "Which puzzles" }).last();
    const top = () => bar.evaluate((e) => e.getBoundingClientRect().top);
    const height = () => page.evaluate(() => document.getElementById("main")?.scrollHeight ?? 0);
    await page.waitForTimeout(800);
    const [barBefore, heightBefore] = [await top(), await height()];
    release();
    await expect(page.getByText("No puzzles yet")).toBeVisible();
    expect(await top()).toBe(barBefore);
    expect(await height()).toBe(heightBefore);

    for (const name of ["Imported", "Bundled", "Community"]) {
        await page.getByRole("button", { name, exact: true }).click();
        expect(await top()).toBe(barBefore);
    }
});
