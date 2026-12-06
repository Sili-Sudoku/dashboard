// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import AppRouter from "@/app/router.tsx";
import { preloadPages } from "@/app/pages.ts";
import { AuthProvider } from "@/hooks/auth_provider.tsx";
import { ToastViewport } from "@/components/ui/toast/index.tsx";
import { clearToasts } from "@/components/ui/toast/toast.ts";
import { SETTINGS_FORMAT, STATS_FORMAT, decodeSaved, encodeSaved } from "@/engine/runtime/saved.ts";
import { SOLVED_EVENT } from "@/engine/runtime/session_types.ts";

beforeAll(preloadPages);

const PUB = "AAAAAAAAAAAAAAAA";
const ann = { username: "ann", createdAt: "2026-11-01T00:00:00Z", isAdmin: false };
const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: body === undefined ? {} : { "content-type": "application/json" },
    });

interface Call {
    method: string;
    path: string;
    body?: { seconds?: number; solvedAt?: string };
}
const calls: Call[] = [];
const serve = (route: (c: Call) => Response) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((path: string, init: RequestInit) => {
            const call: Call = {
                method: init.method ?? "GET",
                path,
                body: typeof init.body === "string" ? (JSON.parse(init.body) as Call["body"]) : undefined,
            };
            calls.push(call);
            return Promise.resolve(route(call));
        }),
    );
const puts = () => calls.filter((c) => c.method === "PUT");

const setStats = (id: string, bestElapsedMs: number, solvedAt?: number) =>
    localStorage.setItem(
        `cpr:stats:${id}`,
        encodeSaved({ elapsedMs: bestElapsedMs, bestElapsedMs, solvedAt }, STATS_FORMAT),
    );
const bestOf = (id: string): number | undefined =>
    (decodeSaved(localStorage.getItem(`cpr:stats:${id}`) ?? "", STATS_FORMAT) as { bestElapsedMs?: number } | undefined)
        ?.bestElapsedMs;

const setup = (settings: object = { syncHistory: true }) => {
    localStorage.setItem("cpr:signed-in", "1");
    localStorage.setItem("cpr:settings", JSON.stringify({ playHintSeen: true, ...settings }));
};
const open = (path = "/settings") =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AuthProvider>
                <AppRouter />
                <ToastViewport />
            </AuthProvider>
        </MemoryRouter>,
    );

beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal("matchMedia", () => ({
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
    }));
});
afterEach(() => {
    cleanup();
    clearToasts();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
});

const empty = { items: [], nextCursor: "" };

describe("opt-in history sync", () => {
    it("makes no history request when the setting is off, even when signed in", async () => {
        setup({ syncHistory: false });
        setStats("mini-sudoku", 60_000);
        serve((c) => (c.path === "/api/v1/me" ? json(200, { user: ann }) : json(500)));
        open();
        await screen.findByRole("heading", { name: "Settings" });
        await waitFor(() => expect(calls.some((c) => c.path === "/api/v1/me")).toBe(true));
        await new Promise((r) => setTimeout(r, 50));
        expect(calls.filter((c) => c.path.includes("history"))).toEqual([]);
    });

    it("makes no request when signed out, even with the setting on", async () => {
        localStorage.setItem("cpr:settings", JSON.stringify({ playHintSeen: true, syncHistory: true }));
        setStats("mini-sudoku", 60_000);
        serve(() => json(500));
        open();
        await screen.findByRole("heading", { name: "Settings" });
        await new Promise((r) => setTimeout(r, 50));
        expect(calls).toEqual([]);
    });

    it("sends bundled and published times only, then keeps better times from the server", async () => {
        setup();
        setStats("mini-sudoku", 61_400, Date.parse("2026-11-01T10:00:00Z"));
        setStats(`pub-${PUB}`, 90_000);
        setStats("my own draft", 30_000); // not a bundled or published id
        setStats("first-puzzle", 200_000);
        serve((c) => {
            if (c.path === "/api/v1/me") return json(200, { user: ann });
            if (c.method === "PUT") return json(200, {});
            return json(200, {
                items: [
                    {
                        puzzleId: "first-puzzle",
                        title: null,
                        seconds: 100,
                        solvedAt: "2026-10-01T00:00:00Z",
                        updatedAt: "x",
                    },
                    { puzzleId: PUB, title: "T", seconds: 500, solvedAt: null, updatedAt: "x" },
                    { puzzleId: "rhyme", title: null, seconds: 77, solvedAt: null, updatedAt: "x" },
                ],
                nextCursor: "",
            });
        });
        open();
        await waitFor(() => expect(calls.some((c) => c.method === "GET" && c.path.includes("history"))).toBe(true));
        const sent = Object.fromEntries(puts().map((c) => [c.path.split("/").pop(), c.body]));
        expect(Object.keys(sent).sort()).toEqual(["first-puzzle", "mini-sudoku", PUB].sort());
        expect(sent["mini-sudoku"]).toEqual({ seconds: 61, solvedAt: "2026-11-01T10:00:00.000Z" });
        await waitFor(() => expect(bestOf("first-puzzle")).toBe(100_000)); // the server was faster
        expect(bestOf(`pub-${PUB}`)).toBe(90_000); // the local time was faster
        expect(bestOf("rhyme")).toBe(77_000); // new on this device
        expect(bestOf("my own draft")).toBe(30_000);
    });

    it("sends a new solve after a short wait, and only that solve", async () => {
        setup();
        setStats("mini-sudoku", 61_000);
        serve((c) =>
            c.path === "/api/v1/me" ? json(200, { user: ann }) : c.method === "PUT" ? json(200, {}) : json(200, empty),
        );
        open();
        await waitFor(() => expect(puts()).toHaveLength(1));
        setStats("first-puzzle", 20_000);
        act(() => {
            window.dispatchEvent(new Event(SOLVED_EVENT));
        });
        expect(puts()).toHaveLength(1); // debounced
        await waitFor(() => expect(puts()).toHaveLength(2), { timeout: 4000 });
        expect(puts()[1]!.path).toBe("/api/v1/me/history/first-puzzle");
    });

    it("fails quietly and tries again", async () => {
        setup();
        setStats("mini-sudoku", 61_000);
        let failures = 1;
        serve((c) => {
            if (c.path === "/api/v1/me") return json(200, { user: ann });
            if (c.method === "PUT") return failures-- > 0 ? json(500, { error: "boom" }) : json(200, {});
            return json(200, empty);
        });
        vi.useFakeTimers({ shouldAdvanceTime: true });
        open();
        await waitFor(() => expect(puts()).toHaveLength(1));
        expect(screen.queryByRole("alert")).toBeNull();
        await vi.advanceTimersByTimeAsync(31_000);
        await waitFor(() => expect(puts()).toHaveLength(2));
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("has a switch in Settings that is off by default", async () => {
        serve(() => json(500));
        open();
        const box = (await screen.findByRole("checkbox", { name: /sync my solve history/i })) as HTMLInputElement;
        expect(box.checked).toBe(false);
        fireEvent.click(box);
        expect(decodeSaved(localStorage.getItem("cpr:settings")!, SETTINGS_FORMAT)).toMatchObject({
            syncHistory: true,
        });
    });
});

describe("History page", () => {
    it("sends a signed-out visitor to sign in", async () => {
        serve(() => json(500));
        open("/history");
        expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    });

    it("lists times with titles, pages, and deletes after a confirm", async () => {
        setup({ syncHistory: false });
        serve((c) => {
            if (c.path === "/api/v1/me") return json(200, { user: ann });
            if (c.method === "DELETE") return json(204);
            if (c.path.includes("cursor=n1"))
                return json(200, {
                    items: [{ puzzleId: "mini-sudoku", title: null, seconds: 75, solvedAt: null, updatedAt: "x" }],
                    nextCursor: "",
                });
            return json(200, {
                items: [
                    {
                        puzzleId: PUB,
                        title: "<i>Mine</i>",
                        seconds: 3725,
                        solvedAt: "2026-11-01T10:00:00Z",
                        updatedAt: "x",
                    },
                ],
                nextCursor: "n1",
            });
        });
        open("/history");
        expect(await screen.findByRole("link", { name: "<i>Mine</i>" })).toBeTruthy();
        expect(screen.getByText("62:05")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Show more" }));
        expect(await screen.findByRole("link", { name: "Mini Sudoku (primitive-only)" })).toBeTruthy();
        expect(screen.getByText("1:15")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Delete my synced history" }));
        expect(calls.some((c) => c.method === "DELETE")).toBe(false);
        fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
        await screen.findByText(/Nothing here yet/);
        expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
    });

    it("says so when the server cannot be reached", async () => {
        setup({ syncHistory: false });
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
        open("/history");
        expect(await screen.findByText(/Cannot reach the server/)).toBeTruthy();
    });
});

describe("History page and a running sync", () => {
    it("shows rows that a sync brings in while the page is open", async () => {
        setup();
        setStats("mini-sudoku", 61_000);
        let pushed = false;
        serve((c) => {
            if (c.path === "/api/v1/me") return json(200, { user: ann });
            if (c.method === "PUT") {
                pushed = true;
                return json(200, {});
            }
            return json(200, {
                items: pushed
                    ? [{ puzzleId: "mini-sudoku", title: null, seconds: 61, solvedAt: null, updatedAt: "x" }]
                    : [],
                nextCursor: "",
            });
        });
        open("/history");
        expect(await screen.findByRole("link", { name: "Mini Sudoku (primitive-only)" })).toBeTruthy();
    });
});
