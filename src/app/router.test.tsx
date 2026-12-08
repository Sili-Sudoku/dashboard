// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import AppRouter from "@/app/router.tsx";
import { preloadPages } from "@/app/pages.ts";
import { encodePuzzle } from "@/engine/runtime/serialization.ts";
import { miniSudoku } from "@/engine/puzzles/mini_sudoku.ts";

beforeAll(preloadPages);

beforeEach(() => {
    localStorage.setItem("cpr:settings", JSON.stringify({ v: 1, data: { showPuzzleIntro: false } }));
    // AppRouter renders useTheme(), which reads matchMedia.
    // jsdom does not implement matchMedia. This is the same stub as in use_theme.test.ts.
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

/**
 * The board needs a *definite* height from .app/.app-main down, to size its SVG correctly.
 * An explicit class that depends on the route gives this height.
 * A CSS :has(.board-wrap) structural match is not used.
 * Where :has() is not supported, it does nothing and gives no error.
 * The layout then falls back to the plain centered layout.
 * That failure already broke the board sizing once.
 * Author also embeds a live preview board (next to the JSON editor), so it has the same treatment as Play.
 * Only Home is a plain centered page.
 */
describe("AppRouter — board-route layout class", () => {
    it("adds app--board/app-main--board on a puzzle route", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/p/demo-mixed"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        expect(container.querySelector(".app.app--board")).not.toBeNull();
        expect(container.querySelector(".app-main.app-main--board")).not.toBeNull();
    });

    it("leaves the classes off the home route", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        expect(container.querySelector(".app.app--board")).toBeNull();
        expect(container.querySelector(".app-main.app-main--board")).toBeNull();
    });

    it("renders a not-found page for an unknown path", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/nope"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        expect(container.querySelector(".error-page h1")?.textContent).toBe("Page not found");
    });

    it("also adds the classes on the author route, which embeds a live preview board", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/new"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        expect(container.querySelector(".app.app--board")).not.toBeNull();
        expect(container.querySelector(".app-main.app-main--board")).not.toBeNull();
    });
});

describe("AppRouter — document title", () => {
    const at = (path: string) =>
        render(
            <MemoryRouter initialEntries={[path]}>
                <AppRouter />
            </MemoryRouter>,
        );

    it("uses the bare app title on the home route", () => {
        at("/");
        expect(document.title).toBe("Sili Sudoku");
    });

    it("prefixes the route's name on pages without their own header", () => {
        at("/settings");
        expect(document.title).toBe("Settings · Sili Sudoku");
    });

    it("lets the gear close the settings page", () => {
        at("/settings");
        fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
        expect(document.title).toBe("Sili Sudoku");
        expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
    });

    it("shows a loader while a lazy page loads", () => {
        // A lazy page shows the loader only the first time that anything renders it. No other test in this file renders
        // the history page, so it is still unloaded here, however fast the machine is.
        at("/history");
        expect(screen.getByRole("status").textContent).toContain("Loading");
    });

    it("names the not-found page", () => {
        at("/nope");
        expect(document.title).toBe("Page not found · Sili Sudoku");
    });

    it("uses the title a page registers via usePageHeader (the author page's)", () => {
        at("/new");
        expect(document.title).toBe("Author a puzzle · Sili Sudoku");
    });
});

describe("AppRouter — skip link", () => {
    it("is the first focusable element, and moves focus to the main region without changing the route", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/puzzles"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        const link = container.querySelector<HTMLAnchorElement>("a.skip-link");
        expect(link?.textContent).toBe("Skip to content");
        expect(container.querySelector("a, button, [tabindex='0']")).toBe(link);
        fireEvent.click(link as HTMLElement);
        expect(document.activeElement).toBe(container.querySelector("main#main"));
    });
});

describe("AppRouter — the byline of a puzzle with a source", () => {
    const route = (source?: string) =>
        `/p/${encodePuzzle({ ...miniSudoku, metadata: { ...miniSudoku.metadata, author: "Ada", ...(source ? { source } : {}) } })}`;

    const open = (path: string) =>
        render(
            <MemoryRouter initialEntries={[path]}>
                <AppRouter />
            </MemoryRouter>,
        );

    it("is a link-like button that asks before leaving", async () => {
        const win = vi.spyOn(window, "open").mockImplementation(() => null);
        open(route("https://example.com/p/1"));
        const byline = await screen.findByRole("button", { name: "by Ada" });
        expect(byline.classList.contains("app-header-byline-link")).toBe(true);
        fireEvent.click(byline);
        expect(screen.getByRole("dialog", { name: /be careful with this link/i }).textContent).toContain(
            "https://example.com/p/1",
        );
        expect(win).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Open link" }));
        expect(win).toHaveBeenCalledWith("https://example.com/p/1", "_blank", "noopener,noreferrer");
        win.mockRestore();
    });

    it("is plain text when the puzzle has no source", async () => {
        open(route());
        const byline = await screen.findByText("by Ada");
        expect(byline.tagName).toBe("SPAN");
        expect(screen.queryByRole("button", { name: "by Ada" })).toBeNull();
    });
});

describe("AppRouter — AI disclaimer", () => {
    it("links to the disclaimer page from the landing footer", async () => {
        render(
            <MemoryRouter initialEntries={["/"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        fireEvent.click(await screen.findByRole("link", { name: "AI disclaimer" }));
        expect(await screen.findByRole("heading", { name: "AI disclaimer" })).toBeTruthy();
        expect(screen.getByText(/never generate puzzles or art/)).toBeTruthy();
    });
});

describe("AppRouter — puzzle ownership", () => {
    it("links to the ownership page from the landing footer", async () => {
        render(
            <MemoryRouter initialEntries={["/"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        fireEvent.click(await screen.findByRole("link", { name: "Puzzle ownership" }));
        expect(await screen.findByRole("heading", { name: "Puzzle ownership" })).toBeTruthy();
        expect(screen.getByText(/Everything you make is yours/)).toBeTruthy();
    });
});

describe("AppRouter — privacy", () => {
    it("tells people on the settings page what stays on the device and what a server stores", async () => {
        render(
            <MemoryRouter initialEntries={["/settings"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        expect(await screen.findByText("Your data")).toBeTruthy();
        expect(screen.getByText(/no tracking and no analytics/)).toBeTruthy();
        expect(screen.getByText(/signing in is optional/)).toBeTruthy();
        expect(screen.getByText(/only if you turn that on/)).toBeTruthy();
    });
});

describe("AppRouter — feedback", () => {
    it("links to an email from the landing footer and from the settings page", async () => {
        const { unmount } = render(
            <MemoryRouter initialEntries={["/"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        const footer = await screen.findByRole("link", { name: "Feedback" });
        expect(footer.getAttribute("href")).toMatch(/^mailto:/);
        expect(footer.getAttribute("data-tip")).toBe("contact+sudoku@silical.dev");
        unmount();

        render(
            <MemoryRouter initialEntries={["/settings"]}>
                <AppRouter />
            </MemoryRouter>,
        );
        const row = await screen.findByRole("link", { name: "Send feedback" });
        expect(row.getAttribute("href")).toMatch(/^mailto:/);
        expect(row.getAttribute("data-tip")).toBe("contact+sudoku@silical.dev");
    });
});
