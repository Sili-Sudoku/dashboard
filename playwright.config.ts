import { defineConfig, devices } from "@playwright/test";

// Runs against the production build, because the service worker only exists there.
export default defineConfig({
    // The specs import fixtures from src/, which use the @/ alias.
    tsconfig: "./tsconfig.app.json",
    testDir: "e2e",
    testIgnore: ["mvp.spec.ts", "baseline.spec.ts"], // mvp needs the API (npm run test:e2e:mvp). baseline: npm run baseline:compare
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
    webServer: {
        command: "npm run build && npx vite preview --port 4199 --strictPort",
        url: "http://localhost:4199",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
