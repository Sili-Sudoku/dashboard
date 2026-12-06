// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import Play from "@/features/play/index.tsx";
import ImportedPuzzles from "@/features/imported/section.tsx";
import { firstPuzzle } from "@/engine/puzzles/first_puzzle.ts";
import { encodePuzzle } from "@/engine/runtime/serialization.ts";

import { getImported, isImportedId, listImported, removeImported, saveImported } from "@/services/imported_library.ts";

afterEach(() => {
    cleanup();
    localStorage.clear();
});

const open = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/p/:ref" element={<Play />} />
                <Route path="/i/:ref" element={<Play imported />} />
            </Routes>
        </MemoryRouter>,
    );

describe("imported puzzles stay on this device", () => {
    it("saves under a stable local id and lists it", () => {
        const a = saveImported(firstPuzzle);
        const b = saveImported(firstPuzzle);
        if (a instanceof Error || b instanceof Error) throw new Error("not saved");
        expect(a.id).toBe(b.id);
        expect(isImportedId(a.id)).toBe(true);
        expect(listImported()).toHaveLength(1);
        expect(getImported(a.id)?.metadata.id).toBe(a.id);
    });

    it("gives each card its own box for the stretched title link, so a card cannot cover another one", () => {
        // The title link covers its whole card with an absolutely placed overlay (.pc-link::after). Without a
        // positioned card, the overlay of one link covers the page: every hover and click goes to the same puzzle.
        saveImported(firstPuzzle);
        saveImported({ ...firstPuzzle, metadata: { ...firstPuzzle.metadata, title: "Another" } });
        const { container } = render(
            <MemoryRouter>
                <ImportedPuzzles />
            </MemoryRouter>,
        );
        const cards = container.querySelectorAll("li.pc-imported");
        expect(cards).toHaveLength(2);
        cards.forEach((card) => expect(card.classList.contains("pc-stretch")).toBe(true));
    });

    it("keeps a puzzle whose own solution breaks its rules (a rule was misread), without the solution", () => {
        const solution = { ...(firstPuzzle.solution ?? {}) };
        const [a, b] = Object.keys(solution);
        [solution[a], solution[b]] = [solution[b], solution[a]];
        const saved = saveImported({ ...firstPuzzle, solution });
        if (saved instanceof Error) throw saved;
        expect(saved.note).toContain("left out");
        expect(getImported(saved.id)?.solution).toBeUndefined();
    });

    it("removes the puzzle and its progress", () => {
        const saved = saveImported(firstPuzzle);
        if (saved instanceof Error) throw saved;
        localStorage.setItem(`cpr:progress:${saved.id}`, "{}");
        removeImported(saved.id);
        expect(localStorage.length).toBe(0);
    });

    it("opens from /i/<id> with no Share link and no JSON view", async () => {
        const saved = saveImported(firstPuzzle);
        if (saved instanceof Error) throw saved;
        open(`/i/${saved.id}`);
        fireEvent.click(await screen.findByRole("button", { name: "Puzzle actions" }));
        await screen.findByRole("menu");
        expect(screen.queryByText("Share link")).toBeNull();
        expect(screen.queryByText("View JSON")).toBeNull();
    });

    it("control: a bundled puzzle does show them", async () => {
        open(`/p/${firstPuzzle.metadata.id}`);
        fireEvent.click(await screen.findByRole("button", { name: "Puzzle actions" }));
        expect(await screen.findByText("Share link")).toBeDefined();
        expect(screen.getByText("View JSON")).toBeDefined();
    });

    it("says so when the id is not in this browser", async () => {
        open("/i/sp-0123456789");
        expect(await screen.findByText("This puzzle is not on this device")).toBeDefined();
    });

    it("never opens an import through /p/", async () => {
        const saved = saveImported(firstPuzzle);
        if (saved instanceof Error) throw saved;
        open(`/p/${saved.id}`);
        expect(await screen.findByText("This puzzle could not be opened")).toBeDefined();
        expect(encodePuzzle(firstPuzzle)).not.toContain(saved.id);
    });
});
