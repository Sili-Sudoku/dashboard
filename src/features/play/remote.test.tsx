// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import AppRouter from "@/app/router.tsx";
import { preloadPages } from "@/app/pages.ts";
import { AuthProvider } from "@/hooks/auth_provider.tsx";
import { ToastViewport } from "@/components/ui/toast/index.tsx";
import { clearToasts } from "@/components/ui/toast/toast.ts";
import { saveToken, readTokens } from "@/features/publish/delete_tokens.ts";
import { miniSudoku } from "@/puzzles/mini_sudoku.ts";

beforeAll(preloadPages);

const ID = "AAAAAAAAAAAAAAAA";
const ann = { username: "ann", createdAt: "2026-11-01T00:00:00Z", isAdmin: false };

const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: body === undefined ? {} : { "content-type": "application/json" },
    });

const calls: { method: string; path: string; headers: Record<string, string> }[] = [];
const serve = (route: (method: string, path: string) => Response) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((path: string, init: RequestInit) => {
            calls.push({ method: init.method ?? "GET", path, headers: (init.headers ?? {}) as Record<string, string> });
            return Promise.resolve(route(init.method ?? "GET", path));
        }),
    );

const published = (extra: object = {}) => ({ id: ID, status: "published", puzzle: miniSudoku, mine: false, ...extra });

const open = (path = `/p/${ID}`) =>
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
    vi.unstubAllGlobals();
    localStorage.clear();
});

const menuItem = async (name: RegExp) => {
    fireEvent.click(await screen.findByRole("button", { name: "Puzzle actions" }));
    return screen.findByRole("menuitem", { name });
};

describe("Play a puzzle from the server", () => {
    it("loads it by id and plays it", async () => {
        serve(() => json(200, published()));
        open();
        await screen.findByRole("button", { name: "Puzzle actions" });
        expect(calls[0]).toMatchObject({ method: "GET", path: `/api/v1/puzzles/${ID}` });
    });

    it("does not call the server for a bundled puzzle or a link that holds the puzzle", async () => {
        serve(() => json(500));
        open("/p/mini-sudoku");
        await screen.findByRole("button", { name: "Puzzle actions" });
        expect(calls).toEqual([]);
    });

    it("explains a missing puzzle", async () => {
        serve(() => json(404, { error: "not found", code: "not_found" }));
        open();
        expect(await screen.findByRole("heading", { name: "This puzzle is not here" })).toBeTruthy();
    });

    it("explains a rejected puzzle", async () => {
        serve(() =>
            json(200, {
                id: ID,
                status: "rejected",
                mine: false,
                verdict: { valid: false, solutions: "none", errors: ["no"] },
            }),
        );
        open();
        expect(await screen.findByRole("heading", { name: "This puzzle was not accepted" })).toBeTruthy();
    });

    it("waits for a pending puzzle and opens it when it is published", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        let n = 0;
        serve(() => json(200, ++n < 2 ? { id: ID, status: "pending", mine: false } : published()));
        open();
        expect((await screen.findByRole("status")).textContent).toMatch(/still checking/i);
        await vi.advanceTimersByTimeAsync(2100);
        await screen.findByRole("button", { name: "Puzzle actions" });
        vi.useRealTimers();
    });

    it("does not trust the shape of what the server sends", async () => {
        serve(() =>
            json(
                200,
                published({ puzzle: { version: 1, metadata: { id: "x", title: "<img src=x onerror=alert(1)>" } } }),
            ),
        );
        open();
        expect(await screen.findByRole("heading", { name: "This puzzle could not be opened" })).toBeTruthy();
    });

    it("sends a signed-out visitor who reports to the sign-in page", async () => {
        serve(() => json(200, published()));
        open();
        fireEvent.click(await menuItem(/report puzzle/i));
        expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
        expect(calls.some((c) => c.method === "POST")).toBe(false);
    });

    it("reports as a signed-in user after a confirm", async () => {
        localStorage.setItem("cpr:signed-in", "1");
        serve((method, path) => {
            if (path === "/api/v1/me") return json(200, { user: ann });
            if (method === "POST") return json(204);
            return json(200, published());
        });
        open();
        await waitFor(() => expect(calls.some((c) => c.path === "/api/v1/me")).toBe(true));
        const item = await menuItem(/report puzzle/i);
        fireEvent.click(item);
        fireEvent.click(await screen.findByRole("menuitem", { name: /really report/i }));
        expect((await screen.findAllByText(/reported. thank you/i)).length).toBeGreaterThan(0);
        const post = calls.find((c) => c.method === "POST");
        expect(post?.path).toBe(`/api/v1/puzzles/${ID}/report`);
        expect(post?.headers["X-Requested-With"]).toBe("sudoku");
    });

    it("offers delete to the token holder only, and sends the token", async () => {
        serve((method) => (method === "DELETE" ? json(204) : json(200, published())));
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Puzzle actions" }));
        expect(screen.queryByRole("menuitem", { name: /delete puzzle/i })).toBeNull();
        cleanup();

        saveToken(ID, "tok-1");
        open();
        fireEvent.click(await menuItem(/delete puzzle/i));
        fireEvent.click(await screen.findByRole("menuitem", { name: /really delete/i }));
        expect((await screen.findAllByText("Puzzle deleted.")).length).toBeGreaterThan(0);
        const del = calls.find((c) => c.method === "DELETE");
        expect(del?.headers["X-Delete-Token"]).toBe("tok-1");
        expect(readTokens()).toEqual({});
    });

    it("shares a short link for a server puzzle", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
        serve(() => json(200, published()));
        open();
        fireEvent.click(await menuItem(/share link/i));
        await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/p/${ID}$`))));
    });

    it("opens the ratings and comments lane from the menu", async () => {
        serve((_m, path) => {
            if (path.endsWith("/ratings"))
                return json(200, { ratingCount: 0, rating: 0, difficultyCount: 0, feltDifficulty: 0, mine: null });
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            if (path.endsWith("/comments")) return json(200, { items: [], nextCursor: "" });
            return json(200, published());
        });
        open();
        fireEvent.click(await menuItem(/ratings and comments/i));
        expect(await screen.findByRole("region", { name: "Ratings and comments" })).toBeTruthy();
        expect(await screen.findByText("No stars yet.")).toBeTruthy();
    });

    it("has no ratings lane for a bundled puzzle", async () => {
        serve(() => json(500));
        open("/p/mini-sudoku");
        fireEvent.click(await screen.findByRole("button", { name: "Puzzle actions" }));
        expect(screen.queryByRole("menuitem", { name: /ratings and comments/i })).toBeNull();
    });
});
