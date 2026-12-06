// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { AuthProvider } from "@/hooks/auth_provider.tsx";
import { readTokens } from "@/features/publish/delete_tokens.ts";
import PublishPanel from "@/features/publish/publish_panel.tsx";
import { miniSudoku } from "@/puzzles/mini_sudoku.ts";

const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: body === undefined ? {} : { "content-type": "application/json" },
    });

type Route = (method: string, path: string, body: unknown) => Response;
const sent: { method: string; path: string; body: unknown }[] = [];
const serve = (route: Route) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((path: string, init: RequestInit) => {
            const body = init.body ? JSON.parse(init.body as string) : undefined;
            sent.push({ method: init.method ?? "GET", path, body });
            return Promise.resolve(route(init.method ?? "GET", path, body));
        }),
    );

const renderPanel = () =>
    render(
        <MemoryRouter>
            <AuthProvider>
                <PublishPanel definition={miniSudoku} />
            </AuthProvider>
        </MemoryRouter>,
    );

const clickPublish = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
    });
};

beforeEach(() => {
    sent.length = 0;
    vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
});

describe("Publish panel", () => {
    it("publishes signed out: pending, then published, with the link and the delete token shown once", async () => {
        serve((method, path) => {
            if (method === "POST")
                return json(202, { id: "AAAAAAAAAAAAAAAA", status: "pending", deleteToken: "tok-123" });
            if (path.endsWith("AAAAAAAAAAAAAAAA"))
                return json(200, { id: "AAAAAAAAAAAAAAAA", status: "published", mine: false });
            return json(404, { error: "x" });
        });
        renderPanel();
        fireEvent.change(screen.getByLabelText("Author credit"), { target: { value: "  Ann  " } });
        fireEvent.change(screen.getByLabelText(/source link/i), { target: { value: "https://example.com/p" } });
        await clickPublish();

        expect(await screen.findByRole("heading", { name: "Published" })).toBeTruthy();
        expect(screen.getByText(/\/p\/AAAAAAAAAAAAAAAA/)).toBeTruthy();
        expect(screen.getByText("tok-123")).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toMatch(/shown once/);
        expect(readTokens()).toEqual({ AAAAAAAAAAAAAAAA: "tok-123" });

        const post = sent.find((s) => s.method === "POST");
        const metadata = (post?.body as { metadata: Record<string, string> }).metadata;
        expect(metadata.author).toBe("Ann");
        expect(metadata.source).toBe("https://example.com/p");
    });

    it("shows no token to a signed-in publisher", async () => {
        localStorage.setItem("cpr:signed-in", "1");
        serve((method, path) => {
            if (path === "/api/v1/me")
                return json(200, { user: { username: "ann", createdAt: "2026-11-01T00:00:00Z", isAdmin: false } });
            if (method === "POST") return json(202, { id: "BBBBBBBBBBBBBBBB", status: "pending" });
            return json(200, { id: "BBBBBBBBBBBBBBBB", status: "published", mine: true });
        });
        renderPanel();
        await waitFor(() => expect(screen.getByLabelText("Author credit").getAttribute("placeholder")).toBe("ann"));
        await clickPublish();
        expect(await screen.findByRole("heading", { name: "Published" })).toBeTruthy();
        expect(screen.queryByText(/delete token/i)).toBeNull();
        expect(readTokens()).toEqual({});
    });

    it("lists the reasons when the server rejects the puzzle", async () => {
        serve((method) =>
            method === "POST"
                ? json(202, { id: "CCCCCCCCCCCCCCCC", status: "pending", deleteToken: "t" })
                : json(200, {
                      id: "CCCCCCCCCCCCCCCC",
                      status: "rejected",
                      verdict: { valid: false, solutions: "none", errors: ["the puzzle has no solution"] },
                  }),
        );
        renderPanel();
        await clickPublish();
        expect((await screen.findByText("the puzzle has no solution")).closest("[role=alert]")).toBeTruthy();
    });

    it("says that the server is out of reach and keeps the form", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
        renderPanel();
        await clickPublish();
        expect((await screen.findByRole("alert")).textContent).toMatch(/cannot reach the server/i);
        expect((screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("blocks a source link that is not https", () => {
        renderPanel();
        fireEvent.change(screen.getByLabelText(/source link/i), { target: { value: "javascript:alert(1)" } });
        expect((screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText(/starts with https/i)).toBeTruthy();
    });

    it("states the licence in the flow", () => {
        renderPanel();
        expect(screen.getByText(/You keep your rights/)).toBeTruthy();
        expect(screen.getByRole("link", { name: "Puzzle ownership" }).getAttribute("href")).toBe("/ownership");
    });
});
