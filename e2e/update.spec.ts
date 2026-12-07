import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";

import { expect, test, type Browser } from "@playwright/test";

// Build to build: a user has the app open, then a new build is deployed. Every tab must end up on the new build.
// Two real builds are made and served from one directory that the test swaps, as a deploy does. The old build's
// files are gone after the swap (hashed chunks of a real host are removed too).

const TYPES: Record<string, string> = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".webmanifest": "application/manifest+json",
    ".txt": "text/plain",
};

let tmp: string;
const dirs = { A: "", B: "" };

test.beforeAll(() => {
    test.setTimeout(240_000);
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sili-update-"));
    for (const id of ["A", "B"] as const) {
        dirs[id] = path.join(tmp, id);
        execFileSync("npx", ["vite", "build", "--outDir", dirs[id], "--emptyOutDir"], {
            env: { ...process.env, VITE_BUILD_ID: id },
            stdio: "pipe",
        });
    }
});

test.afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** A static host with a root that can be swapped. Pages and the worker are never cached, as on a normal host. */
const host = async () => {
    let root = dirs.A;
    const server = http.createServer((req, res) => {
        const url = new URL(req.url ?? "/", "http://x").pathname;
        let file = path.join(root, url);
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            // Missing files are 404, except page routes, which get the app shell.
            if (path.extname(url)) {
                res.writeHead(404).end();
                return;
            }
            file = path.join(root, "index.html");
        }
        const immutable = url.startsWith("/assets/");
        res.writeHead(200, {
            "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
            "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
        });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as { port: number };
    return {
        origin: `http://localhost:${port}`,
        deploy: (id: "A" | "B") => void (root = dirs[id]),
        close: () => server.close(),
    };
};

/** Opens the app on build A, and waits until the service worker of A controls the page. */
const openOnA = async (browser: Browser) => {
    const site = await host();
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(site.origin + "/puzzles");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    expect(await build(page)).toBe("A");
    return { site, context, page };
};

const build = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.dataset.build);

/** The build while the page may reload. A read during a reload fails ("Execution context was destroyed"), so poll again. */
const buildAfterReload = async (page: import("@playwright/test").Page) => {
    try {
        return await build(page);
    } catch (error) {
        if (error instanceof Error && /context was destroyed|navigat/i.test(error.message)) return undefined;
        throw error;
    }
};

// The worker takes a moment to install and take over. 20 seconds is far more than a user should wait.
const ON_B = { timeout: 20_000 };

test("an open tab moves to the new build without a reload", async ({ browser }) => {
    const { site, context, page } = await openOnA(browser);
    site.deploy("B");
    await expect.poll(() => buildAfterReload(page), ON_B).toBe("B");
    await context.close();
    site.close();
});

test("a reload moves to the new build", async ({ browser }) => {
    const { site, context, page } = await openOnA(browser);
    site.deploy("B");
    await page.reload();
    await expect.poll(() => buildAfterReload(page), ON_B).toBe("B");
    await context.close();
    site.close();
});

test("a new tab opens on the new build", async ({ browser }) => {
    const { site, context } = await openOnA(browser);
    site.deploy("B");
    const tab = await context.newPage();
    await tab.goto(site.origin + "/puzzles");
    await expect.poll(() => buildAfterReload(tab), ON_B).toBe("B");
    await context.close();
    site.close();
});
