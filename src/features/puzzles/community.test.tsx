// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import PuzzleList from "@/features/puzzles/index.ts";

const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const item = (n: number, extra: object = {}) => ({
    id: `id${String(n).padStart(14, "0")}`,
    title: `Puzzle ${n}`,
    tags: ["classic"],
    variants: ["killer"],
    owner: "ann",
    createdAt: "2026-11-01T00:00:00Z",
    ...extra,
});

const urls: string[] = [];
const serve = (route: (url: URL) => Response) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((path: string) => {
            urls.push(path);
            return Promise.resolve(route(new URL(path, "http://x")));
        }),
    );

const open = () =>
    render(
        <MemoryRouter>
            <PuzzleList />
        </MemoryRouter>,
    );

beforeEach(() => {
    urls.length = 0;
    vi.stubGlobal("matchMedia", () => ({
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
    }));
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("Browse: community puzzles", () => {
    it("holds the space, then shows the cards, as text", async () => {
        serve(() =>
            json(200, {
                items: [item(1, { title: "<b>bold</b>", author: "<script>x</script>" })],
                nextCursor: "",
            }),
        );
        const { container } = open();
        expect(container.querySelector(".puzzle-card--placeholder")).toBeTruthy();
        expect(await screen.findByText("<b>bold</b>")).toBeTruthy();
        expect(container.querySelector(".puzzles-community b, .puzzles-community script")).toBeNull();
        expect(screen.getByText(/by <script>x<\/script>/)).toBeTruthy();
        expect(container.querySelector(".puzzle-card--placeholder")).toBeNull();
    });

    it("links a card to the server puzzle", async () => {
        serve(() => json(200, { items: [item(1)], nextCursor: "" }));
        open();
        const link = await screen.findByRole("link", { name: /Puzzle 1/ });
        expect(link.getAttribute("href")).toBe("/p/id00000000000001");
    });

    it("pages with a cursor", async () => {
        serve((url) =>
            url.searchParams.get("cursor")
                ? json(200, { items: [item(2)], nextCursor: "" })
                : json(200, { items: [item(1)], nextCursor: "next-1" }),
        );
        open();
        fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
        expect(await screen.findByRole("link", { name: /Puzzle 2/ })).toBeTruthy();
        expect(screen.getByRole("link", { name: /Puzzle 1/ })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
        expect(urls.at(-1)).toContain("cursor=next-1");
    });

    it("filters by tag, variant and difficulty", async () => {
        serve(() => json(200, { items: [], nextCursor: "" }));
        open();
        await screen.findByText(/no puzzles yet/i);
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: "classic" } });
        fireEvent.click(screen.getByRole("button", { name: "Filter" }));
        await waitFor(() => expect(urls.at(-1)).toContain("tag=classic"));
        fireEvent.click(screen.getByRole("button", { name: "Filter by variant" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "killer" }));
        await waitFor(() => expect(urls.at(-1)).toContain("variant=killer"));
        fireEvent.click(screen.getByRole("button", { name: "Filter by difficulty" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "hard" }));
        await waitFor(() => expect(urls.at(-1)).toContain("difficulty=hard"));
        expect(await screen.findByText(/no puzzle matches/i)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(urls.at(-1)).not.toContain("tag="));
    });

    it("says it is offline and keeps the bundled puzzles one tab away", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
        open();
        expect(await screen.findByText(/community puzzles are not available/i)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Bundled" }));
        expect(
            screen.getByRole("region", { name: "Bundled puzzles" }).querySelectorAll("a.puzzle-card").length,
        ).toBeGreaterThan(0);
    });

    it("shows a server error with a retry", async () => {
        let fail = true;
        serve(() => (fail ? json(500, { error: "internal error" }) : json(200, { items: [item(1)], nextCursor: "" })));
        open();
        expect((await screen.findByRole("alert")).textContent).toContain("internal error");
        fail = false;
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("link", { name: /Puzzle 1/ })).toBeTruthy();
    });

    it("shows the rating on a card and sorts by top rated", async () => {
        serve(() => json(200, { items: [item(1, { ratingCount: 3, rating: 4.3 })], nextCursor: "" }));
        open();
        expect(await screen.findByText("★ 4.3 (3)")).toBeTruthy();
        expect(urls[0]).not.toContain("sort=top");
        fireEvent.click(screen.getByRole("button", { name: "Sort puzzles" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "Top rated" }));
        await waitFor(() => expect(urls.at(-1)).toContain("sort=top"));
    });
});
