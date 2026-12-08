import { defineConfig, devices } from "@playwright/test";

// Screenshots of the main pages, to compare a refactor with the state before it (docs/REFACTOR_LOG.md).
// Record:  npm run baseline:record   (writes e2e/__baseline__/, which git ignores)
// Compare: npm run baseline:compare  (fails when a page looks different)
export default defineConfig({
    tsconfig: "./tsconfig.app.json",
    testDir: "e2e",
    testMatch: "baseline.spec.ts",
    snapshotPathTemplate: "e2e/__baseline__/{arg}{ext}",
    use: {
        baseURL: "http://localhost:4199",
        storageState: {
            cookies: [],
            origins: [
                {
                    origin: "http://localhost:4199",
                    localStorage: [{ name: "cpr:settings", value: '{"v":1,"data":{"showPuzzleIntro":false}}' }],
                },
            ],
        },
    },
    expect: { toHaveScreenshot: { animations: "disabled", maxDiffPixelRatio: 0.002 } },
    webServer: {
        command: "npm run build && npx vite preview --port 4199 --strictPort",
        url: "http://localhost:4199",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
