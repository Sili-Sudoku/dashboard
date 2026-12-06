// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import AppRouter from "@/app/router.tsx";
import { preloadPages } from "@/app/pages.ts";
import { AuthProvider } from "@/hooks/auth_provider.tsx";
import { ToastViewport } from "@/components/ui/toast/index.tsx";
import { clearToasts } from "@/components/ui/toast/toast.ts";

beforeAll(preloadPages);

const ann = { username: "ann", bio: "", createdAt: "2026-11-01T00:00:00Z", isAdmin: false };
const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: body === undefined ? {} : { "content-type": "application/json" },
    });
const profile = (extra: object = {}) => ({
    username: "maker",
    bio: "I set <b>puzzles</b>\nand more",
    createdAt: "2026-10-01T00:00:00Z",
    followers: 2,
    following: 1,
    followed: false,
    me: false,
    ...extra,
});
const puzzle = (n: number, extra: object = {}) => ({
    id: `id${String(n).padStart(14, "0")}`,
    title: `Puzzle ${n}`,
    tags: [],
    variants: [],
    owner: "maker",
    createdAt: "2026-11-01T00:00:00Z",
    ratingCount: 0,
    rating: 0,
    difficultyCount: 0,
    feltDifficulty: 0,
    ...extra,
});

interface Call {
    method: string;
    path: string;
    body?: unknown;
}
const calls: Call[] = [];
const serve = (route: (c: Call) => Response) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((path: string, init: RequestInit) => {
            const call: Call = {
                method: init.method ?? "GET",
                path,
                body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
            };
            calls.push(call);
            return Promise.resolve(route(call));
        }),
    );
const open = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AuthProvider>
                <AppRouter />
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

const base = (c: Call): Response | undefined => {
    if (c.path === "/api/v1/me") return json(200, { user: ann });
    if (c.path === "/api/v1/users/maker") return json(200, profile());
    if (c.path.startsWith("/api/v1/puzzles?")) return json(200, { items: [puzzle(1)], nextCursor: "" });
    return undefined;
};

describe("creator profile", () => {
    it("shows the bio as text and the creator's puzzles, with a sign-in prompt when signed out", async () => {
        serve((c) => base(c) ?? json(500));
        const { container } = open("/u/maker");
        expect(await screen.findByRole("heading", { name: "maker" })).toBeTruthy();
        expect(screen.getByText(/I set <b>puzzles<\/b>/)).toBeTruthy();
        expect(container.querySelector(".profile-bio b")).toBeNull();
        expect(await screen.findByRole("link", { name: "Puzzle 1" })).toBeTruthy();
        expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBe(2); // the header and the follow prompt
        expect(calls.some((c) => c.path.includes("author=maker"))).toBe(true);
        expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
    });

    it("follows and unfollows, and updates the count", async () => {
        signIn();
        serve((c) => {
            if (c.method === "POST" || c.method === "DELETE") return json(204);
            return base(c) ?? json(500);
        });
        open("/u/maker");
        const button = await screen.findByRole("button", { name: "Follow" });
        fireEvent.click(button);
        await screen.findByRole("button", { name: "Following" });
        expect(screen.getByText(/3 followers/)).toBeTruthy();
        expect(calls.find((c) => c.method === "POST")!.path).toBe("/api/v1/users/maker/follow");
        fireEvent.click(screen.getByRole("button", { name: "Following" }));
        await screen.findByRole("button", { name: "Follow" });
        expect(screen.getByText(/2 followers/)).toBeTruthy();
        expect(calls.find((c) => c.method === "DELETE")!.path).toBe("/api/v1/users/maker/follow");
    });

    it("offers no Follow button on your own page", async () => {
        signIn();
        serve((c) => (c.path === "/api/v1/users/maker" ? json(200, profile({ me: true })) : (base(c) ?? json(500))));
        open("/u/maker");
        expect(await screen.findByRole("link", { name: "Edit your bio" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
    });

    it("says when the user does not exist or the server is out of reach", async () => {
        serve((c) =>
            c.path.startsWith("/api/v1/users/")
                ? json(404, { error: "not found", code: "not_found" })
                : (base(c) ?? json(500)),
        );
        open("/u/ghost");
        expect(await screen.findByRole("heading", { name: "No such creator" })).toBeTruthy();
        cleanup();
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
        open("/u/maker");
        expect(await screen.findByText(/Cannot reach the server, so this profile/)).toBeTruthy();
    });

    it("links a card to the creator, and the card still opens the puzzle", async () => {
        serve((c) => base(c) ?? json(500));
        open("/u/maker");
        await screen.findByRole("link", { name: "Puzzle 1" });
        const creator = screen.getAllByRole("link", { name: "maker" }).find((l) => l.classList.contains("pc-owner"))!;
        expect(creator.getAttribute("href")).toBe("/u/maker");
        expect(screen.getByRole("link", { name: "Puzzle 1" }).getAttribute("href")).toBe("/p/id00000000000001");
    });
});

describe("bio on the account page", () => {
    it("saves a bio and keeps it after leaving the page", async () => {
        signIn();
        serve((c) => {
            if (c.method === "PATCH")
                return json(200, { user: { ...ann, bio: (c.body as { bio: string }).bio.trim() } });
            return base(c) ?? json(500);
        });
        open("/account");
        const box = (await screen.findByLabelText(/About you/)) as HTMLTextAreaElement;
        const save = screen.getByRole("button", { name: "Save bio" }) as HTMLButtonElement;
        expect(save.disabled).toBe(true);
        fireEvent.change(box, { target: { value: "  hello there  " } });
        fireEvent.click(save);
        await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ bio: "  hello there  " }));
        await waitFor(() => expect(box.value).toBe("hello there"));
    });
});

describe("Following tab", () => {
    it("is hidden when signed out, and lists the feed when signed in", async () => {
        serve((c) => {
            if (c.path.startsWith("/api/v1/me/feed"))
                return json(200, { items: [puzzle(7, { title: "Feed one" })], nextCursor: "" });
            return base(c) ?? json(200, { items: [], nextCursor: "" });
        });
        open("/puzzles");
        await screen.findByRole("heading", { name: "From the community" });
        expect(screen.queryByRole("button", { name: "Following" })).toBeNull();
        cleanup();

        signIn();
        open("/puzzles");
        fireEvent.click(await screen.findByRole("button", { name: "Following" }));
        expect(await screen.findByRole("link", { name: "Feed one" })).toBeTruthy();
        expect(calls.at(-1)!.path).toContain("/api/v1/me/feed");
        expect(screen.queryByRole("button", { name: "Filter" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Everyone" }));
        await waitFor(() => expect(calls.at(-1)!.path).toContain("/api/v1/puzzles?"));
    });
});
