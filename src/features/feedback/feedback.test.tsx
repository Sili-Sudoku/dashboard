// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { AuthProvider } from "@/hooks/auth_provider.tsx";
import { ToastViewport } from "@/components/ui/toast/index.tsx";
import { clearToasts } from "@/components/ui/toast/toast.ts";
import Feedback from "./index.tsx";

const ID = "AAAAAAAAAAAAAAAA";
const ann = { username: "ann", createdAt: "2026-11-01T00:00:00Z", isAdmin: false };
const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: body === undefined ? {} : { "content-type": "application/json" },
    });

interface Call {
    method: string;
    path: string;
    body?: string;
}
const calls: Call[] = [];
const serve = (route: (method: string, path: string, body?: string) => Response) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((path: string, init: RequestInit) => {
            const call = { method: init.method ?? "GET", path, body: init.body as string | undefined };
            calls.push(call);
            return Promise.resolve(route(call.method, path, call.body));
        }),
    );

const comment = (id: number, text: string, extra: object = {}) => ({
    id,
    author: "bob",
    text,
    createdAt: "2026-11-02T00:00:00Z",
    mine: false,
    ...extra,
});
const ratings = (extra: object = {}) => ({
    ratingCount: 2,
    rating: 4.5,
    difficultyCount: 1,
    feltDifficulty: 3,
    mine: null,
    ...extra,
});

const open = (mine = false) =>
    render(
        <MemoryRouter>
            <AuthProvider>
                <Feedback id={ID} mine={mine} onClose={() => undefined} />
                <ToastViewport />
            </AuthProvider>
        </MemoryRouter>,
    );

const signIn = () => localStorage.setItem("cpr:signed-in", "1");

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

describe("ratings and comments", () => {
    it("shows totals and solve times to a signed-out visitor, who is asked to sign in", async () => {
        serve((_m, path) => {
            if (path.endsWith("/ratings")) return json(200, ratings());
            if (path.endsWith("/stats")) return json(200, { solves: 3, medianSeconds: 125 });
            return json(200, { items: [], nextCursor: "" });
        });
        open();
        expect(await screen.findByText(/4.5 of 5 stars from 2 people/)).toBeTruthy();
        expect(screen.getByText(/Felt difficulty: 3 of 5/)).toBeTruthy();
        expect(screen.getByText(/3 solvers, median time 2:05/)).toBeTruthy();
        expect(screen.getByText(/to rate this puzzle/)).toBeTruthy();
        expect(await screen.findByText(/to comment/)).toBeTruthy();
        expect(screen.queryByRole("textbox")).toBeNull();
    });

    it("sends a vote, and a second click on the same value clears it", async () => {
        signIn();
        let mine: { stars: number; difficulty: number } | null = null;
        serve((method, path, body) => {
            if (path === "/api/v1/me") return json(200, { user: ann });
            if (method === "PUT") {
                const b = JSON.parse(body ?? "{}") as { stars: number; difficulty: number };
                mine = b.stars || b.difficulty ? b : null;
                return json(200, ratings({ mine }));
            }
            if (path.endsWith("/ratings")) return json(200, ratings({ mine }));
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            return json(200, { items: [], nextCursor: "" });
        });
        open();
        const quality = await screen.findByRole("group", { name: "Quality" });
        const five = quality.querySelectorAll("button")[4]!;
        fireEvent.click(five);
        await waitFor(() => expect(five.getAttribute("aria-pressed")).toBe("true"));
        expect(JSON.parse(calls.find((c) => c.method === "PUT")!.body!)).toEqual({ stars: 5, difficulty: 0 });
        fireEvent.click(five);
        await waitFor(() => expect(five.getAttribute("aria-pressed")).toBe("false"));
        expect(JSON.parse(calls.filter((c) => c.method === "PUT")[1]!.body!)).toEqual({ stars: 0, difficulty: 0 });
    });

    it("does not offer a vote on your own puzzle", async () => {
        signIn();
        serve((_m, path) => {
            if (path === "/api/v1/me") return json(200, { user: ann });
            if (path.endsWith("/ratings")) return json(200, ratings());
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            return json(200, { items: [], nextCursor: "" });
        });
        open(true);
        expect(await screen.findByText("You cannot rate your own puzzle.")).toBeTruthy();
        expect(screen.queryByRole("group", { name: "Quality" })).toBeNull();
    });

    it("shows comment text as text, never as markup", async () => {
        serve((_m, path) => {
            if (path.endsWith("/ratings")) return json(200, ratings());
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            return json(200, {
                items: [comment(1, "<img src=x onerror=alert(1)><b>x</b>", { author: null })],
                nextCursor: "",
            });
        });
        const { container } = open();
        expect(await screen.findByText("<img src=x onerror=alert(1)><b>x</b>")).toBeTruthy();
        expect(screen.getByText("a deleted account")).toBeTruthy();
        expect(container.querySelector(".fb-text img, .fb-text b")).toBeNull();
    });

    it("posts a comment, shows it first, and can delete it", async () => {
        signIn();
        serve((method, path, body) => {
            if (path === "/api/v1/me") return json(200, { user: ann });
            if (method === "POST") {
                const text = (JSON.parse(body ?? "{}") as { text: string }).text;
                return json(201, comment(7, text, { author: "ann", mine: true }));
            }
            if (method === "DELETE") return json(204);
            if (path.endsWith("/ratings")) return json(200, ratings());
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            return json(200, { items: [comment(1, "older")], nextCursor: "" });
        });
        open();
        const box = await screen.findByRole("textbox");
        const post = screen.getByRole("button", { name: "Post comment" });
        expect((post as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(box, { target: { value: "  my take  " } });
        fireEvent.click(post);
        expect(await screen.findByText("my take")).toBeTruthy();
        expect(calls.find((c) => c.method === "POST")!.path).toBe(`/api/v1/puzzles/${ID}/comments`);
        expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");

        const menus = screen.getAllByRole("button", { name: "Comment actions" });
        fireEvent.click(menus[0]!); // the newest comment is first, and it is ours
        fireEvent.click(await screen.findByRole("menuitem", { name: "Delete comment" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: /really delete/i }));
        await waitFor(() => expect(screen.queryByText("my take")).toBeNull());
        expect(calls.find((c) => c.method === "DELETE")!.path).toBe("/api/v1/comments/7");
    });

    it("reports someone else's comment", async () => {
        signIn();
        serve((method, path) => {
            if (path === "/api/v1/me") return json(200, { user: ann });
            if (method === "POST") return json(204);
            if (path.endsWith("/ratings")) return json(200, ratings());
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            return json(200, { items: [comment(4, "rude")], nextCursor: "" });
        });
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Comment actions" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "Report comment" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: /really report/i }));
        await waitFor(() => expect(calls.some((c) => c.path === "/api/v1/comments/4/report")).toBe(true));
    });

    it("pages comments with a cursor", async () => {
        serve((_m, path) => {
            if (path.endsWith("/ratings")) return json(200, ratings());
            if (path.endsWith("/stats")) return json(200, { solves: 0, medianSeconds: null });
            return path.includes("cursor=c2")
                ? json(200, { items: [comment(1, "first")], nextCursor: "" })
                : json(200, { items: [comment(2, "second")], nextCursor: "c2" });
        });
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Show more comments" }));
        expect(await screen.findByText("first")).toBeTruthy();
        expect(screen.getByText("second")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Show more comments" })).toBeNull();
    });

    it("says so when the server cannot be reached", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
        open();
        expect(await screen.findByText("Ratings are not available right now.")).toBeTruthy();
        expect(await screen.findByText("Comments are not available right now.")).toBeTruthy();
    });
});
