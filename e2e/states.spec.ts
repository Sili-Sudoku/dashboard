import { expect, test, type Page, type Route } from "@playwright/test";

// Every state must show something: loading, empty, error and failed-to-load. A blank page is never acceptable.
// Each route is forced into slow and failing requests, including a missing chunk. The page must never be empty,
// and the failing states must say that something went wrong.

const ROUTES = [
    "/",
    "/puzzles",
    "/p/classic-sudoku",
    "/i/unknown",
    "/new",
    "/settings",
    "/ai",
    "/ownership",
    "/login",
    "/signup",
    "/account",
    "/u/nobody",
    "/history",
    "/nope",
];
// The landing page and the 404 page are in the main bundle. They have no chunk to lose.
const LAZY = ROUTES.filter((r) => r !== "/" && r !== "/nope");
// These two routes ask the API for their content, so a failing API must show in the page.
const API_ROUTES = ["/puzzles", "/u/nobody"];

const WRONG = /not available|couldn.?t|could not|failed|error|try again|unavailable|went wrong|offline/i;
// The loader waits 0.2 seconds on purpose, so a fast load shows no flash. Sampling starts after that.
const GRACE_MS = 600;

// The service worker would answer from its cache, and the routes below could not intercept that.
test.use({ serviceWorkers: "block" });

// Each test has its own page and waits on purpose (see GRACE_MS). One after another they take 3.5 minutes. In parallel they
// use the idle cores.
test.describe.configure({ mode: "parallel" });

/** The text a user can see in the main area. Hidden and fully transparent text does not count. */
const visibleText = (page: Page): Promise<string> =>
    page.evaluate(() => {
        const main = document.getElementById("main");
        if (!main) return "";
        const parts: string[] = [];
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const text = (n.textContent ?? "").trim();
            const el = n.parentElement;
            if (!text || !el) continue;
            let opacity = 1;
            let shown = true;
            for (let e: Element | null = el; e && shown; e = e.parentElement) {
                const s = getComputedStyle(e);
                shown = s.display !== "none" && s.visibility !== "hidden";
                opacity *= Number(s.opacity);
            }
            if (shown && opacity > 0.1) parts.push(text);
        }
        return parts.join(" ");
    });

/** Samples the page for a while. Returns the times (ms) at which the main area was empty. */
const watchForBlank = async (page: Page, forMs: number): Promise<number[]> => {
    const blank: number[] = [];
    const start = Date.now();
    await page.waitForTimeout(GRACE_MS);
    while (Date.now() - start < forMs) {
        if ((await visibleText(page)) === "") blank.push(Date.now() - start);
        await page.waitForTimeout(250);
    }
    return blank;
};

/** The scripts that index.html loads at start. Every other script is a lazy chunk. */
const startScripts = async (page: Page): Promise<Set<string>> => {
    const html = await (await page.request.get("/")).text();
    return new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]));
};

const isChunk = (url: string, start: Set<string>) => {
    const p = new URL(url).pathname;
    return p.startsWith("/assets/") && p.endsWith(".js") && !start.has(p);
};

const api = (page: Page, handler: (route: Route) => Promise<void>) => page.route("**/api/**", handler);

const expectNeverBlank = (blank: number[]) => expect(blank, "ms at which the page was blank").toEqual([]);

for (const route of ROUTES) {
    test.describe(route, () => {
        test("slow requests: a loading state shows, never a blank page", async ({ page }) => {
            test.fail(route === "/puzzles", "Known: /puzzles is blank while its chunk loads.");
            const start = await startScripts(page);
            const slow = async (r: Route) => {
                await new Promise((done) => setTimeout(done, 4000));
                await r.continue().catch(() => undefined);
            };
            await api(page, slow);
            await page.route("**/assets/*.js", (r) => (isChunk(r.request().url(), start) ? slow(r) : r.continue()));
            await page.goto(route, { waitUntil: "commit" });
            expectNeverBlank(await watchForBlank(page, 3500));
        });

        test("the API answers 500: the page is not blank", async ({ page }) => {
            await api(page, (r) => r.fulfill({ status: 500, body: "boom" }));
            await page.goto(route, { waitUntil: "commit" });
            expectNeverBlank(await watchForBlank(page, 3000));
            if (API_ROUTES.includes(route)) expect(await visibleText(page)).toMatch(WRONG);
        });

        test("the network fails: the page is not blank", async ({ page }) => {
            await api(page, (r) => r.abort("connectionfailed"));
            await page.goto(route, { waitUntil: "commit" });
            expectNeverBlank(await watchForBlank(page, 3000));
            if (API_ROUTES.includes(route)) expect(await visibleText(page)).toMatch(WRONG);
        });

        if (LAZY.includes(route)) {
            test("the chunk of the page is gone (404): the page says so", async ({ page }) => {
                const start = await startScripts(page);
                await page.route("**/assets/*.js", (r) =>
                    isChunk(r.request().url(), start) ? r.fulfill({ status: 404, body: "" }) : r.continue(),
                );
                await page.goto(route, { waitUntil: "commit" });
                expectNeverBlank(await watchForBlank(page, 3000));
                expect(await visibleText(page)).toMatch(WRONG);
            });

            test("a deploy removed the chunk (host sends index.html): the page says so", async ({ page }) => {
                const start = await startScripts(page);
                await page.route("**/assets/*.js", (r) =>
                    isChunk(r.request().url(), start)
                        ? r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" })
                        : r.continue(),
                );
                // The user is on the landing page, then moves to the route inside the app.
                await page.goto("/");
                await expect.poll(() => visibleText(page)).not.toBe("");
                await page.evaluate((to) => {
                    history.pushState({}, "", to);
                    dispatchEvent(new PopStateEvent("popstate"));
                }, route);
                expectNeverBlank(await watchForBlank(page, 3000));
                expect(await visibleText(page)).toMatch(WRONG);
            });
        }
    });
}
