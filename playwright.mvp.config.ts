import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The MVP walkthrough against the real API and the production build. The API needs a database of its own for this:
// set E2E_DATABASE_URL, for example postgres://postgres:dev@localhost:54329/sudoku_e2e (the dev.sh container) or, in
// claude-box, postgresql://root@cockroach:26257/sudoku_e2e?sslmode=disable. The test users have a random suffix, so the
// database can be reused. Run: E2E_DATABASE_URL=... npm run test:e2e:mvp
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) throw new Error("E2E_DATABASE_URL is not set: the API has no in-memory mode any more");

export default defineConfig({
    tsconfig: "./tsconfig.app.json",
    testDir: "e2e",
    testMatch: "mvp.spec.ts",
    workers: 1,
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
    webServer: [
        {
            command: "npm run -s build:validator && cd ../api && go run ./cmd/api",
            url: "http://127.0.0.1:8080/healthz",
            reuseExistingServer: !process.env.CI,
            timeout: 180_000,
            env: {
                API_ADDR: "127.0.0.1:8080",
                DATABASE_URL: databaseUrl,
                COOKIE_INSECURE: "true",
                VALIDATE_CMD: resolve("dist-tools/validate-puzzle"),
            },
        },
        {
            command: "npm run build && npx vite preview --port 4199 --strictPort",
            url: "http://localhost:4199",
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
    ],
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
