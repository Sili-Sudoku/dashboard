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

const ann = { username: "ann", createdAt: "2026-11-01T10:00:00Z", isAdmin: false };

const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: body === undefined ? {} : { "content-type": "application/json" },
    });

type Handler = (method: string, path: string, body: unknown) => Response | Promise<Response>;
const calls: { method: string; path: string; headers: Record<string, string>; body: unknown }[] = [];

const serve = (handler: Handler) =>
    vi.stubGlobal(
        "fetch",
        vi.fn((url: string, init: RequestInit) => {
            const body = init.body ? JSON.parse(init.body as string) : undefined;
            calls.push({
                method: init.method ?? "GET",
                path: url,
                headers: init.headers as Record<string, string>,
                body,
            });
            return Promise.resolve(handler(init.method ?? "GET", url, body));
        }),
    );

const openApp = (path: string) =>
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
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe("accounts in the header and on the sign-in pages", () => {
    it("makes no account request for a visitor who never signed in", async () => {
        serve(() => json(500));
        openApp("/puzzles");
        await screen.findByRole("heading", { name: "Puzzles" });
        expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
        expect(calls.filter((c) => c.path.endsWith("/me"))).toEqual([]);
    });

    it("signs up with the CSRF header, shows the account menu, signs out", async () => {
        serve((method, path) => {
            if (method === "POST" && path === "/api/v1/accounts") return json(201, { user: ann });
            if (method === "DELETE" && path === "/api/v1/sessions/current") return json(204);
            return json(404, { error: "not found" });
        });
        openApp("/signup");
        fireEvent.change(await screen.findByLabelText("Username"), { target: { value: "ann" } });
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long password" } });
        fireEvent.click(screen.getByRole("button", { name: "Create account" }));

        const menu = await screen.findByRole("button", { name: "Account menu" });
        expect(menu.getAttribute("title")).toBe("ann");
        expect(calls[0]).toMatchObject({ method: "POST", path: "/api/v1/accounts" });
        expect(calls[0]?.headers["X-Requested-With"]).toBe("sudoku");
        expect(calls[0]?.body).toEqual({ username: "ann", password: "a long password" });
        expect(localStorage.getItem("cpr:signed-in")).toBe("1");

        fireEvent.click(menu);
        fireEvent.click(await screen.findByRole("menuitem", { name: /sign out/i }));
        expect(await screen.findByRole("link", { name: "Sign in" })).toBeTruthy();
        expect(localStorage.getItem("cpr:signed-in")).toBeNull();
    });

    it("stays signed in after a reload (the stored hint asks the API who you are)", async () => {
        localStorage.setItem("cpr:signed-in", "1");
        serve((_m, path) => (path === "/api/v1/me" ? json(200, { user: ann }) : json(404, { error: "x" })));
        openApp("/puzzles");
        expect((await screen.findByRole("button", { name: "Account menu" })).getAttribute("title")).toBe("ann");
    });

    it("drops the hint when the server says the session is over", async () => {
        localStorage.setItem("cpr:signed-in", "1");
        serve(() => json(401, { error: "sign in first", code: "unauthenticated" }));
        openApp("/puzzles");
        await screen.findByRole("link", { name: "Sign in" });
        await waitFor(() => expect(localStorage.getItem("cpr:signed-in")).toBeNull());
    });

    it("keeps the hint and the whole app when the API cannot be reached", async () => {
        localStorage.setItem("cpr:signed-in", "1");
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network down")));
        openApp("/puzzles");
        expect(await screen.findByRole("heading", { name: "Puzzles" })).toBeTruthy();
        await screen.findByRole("link", { name: "Sign in" });
        expect(localStorage.getItem("cpr:signed-in")).toBe("1");
    });

    it("shows the server's reason for a failed sign-in as text", async () => {
        serve(() => json(401, { error: "wrong username or password", code: "bad_credentials" }));
        openApp("/login");
        fireEvent.change(await screen.findByLabelText("Username"), { target: { value: "ann" } });
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "nope nope nope" } });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        expect((await screen.findByRole("alert")).textContent).toContain("Wrong username or password.");
    });

    it("shows a clear offline message on the sign-in page", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network down")));
        openApp("/login");
        fireEvent.change(await screen.findByLabelText("Username"), { target: { value: "ann" } });
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long password" } });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        expect((await screen.findByRole("alert")).textContent).toMatch(/cannot reach the server/i);
    });

    it("sends a signed-out visitor from /account to the sign-in page", async () => {
        openApp("/account");
        expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    });

    it("deletes the account only after an explicit choice about the puzzles", async () => {
        localStorage.setItem("cpr:signed-in", "1");
        serve((method, path) => {
            if (path === "/api/v1/me" && method === "GET") return json(200, { user: ann });
            if (path === "/api/v1/me" && method === "DELETE") return json(204);
            return json(404, { error: "x" });
        });
        openApp("/account");
        const remove = await screen.findByRole("button", { name: "Delete my account" });
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long password" } });
        expect((remove as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(screen.getByRole("button", { name: /delete them too/i }));
        fireEvent.click(remove);
        await waitFor(() => expect(calls.at(-1)).toMatchObject({ method: "DELETE", path: "/api/v1/me" }));
        expect(calls.at(-1)?.body).toEqual({ password: "a long password", puzzles: "delete" });
        await screen.findByRole("link", { name: "Sign in" });
        expect(localStorage.getItem("cpr:signed-in")).toBeNull();
    });
});
