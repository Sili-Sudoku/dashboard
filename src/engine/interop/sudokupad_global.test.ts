import { describe, expect, it } from "vitest";
import { globalRules } from "@/engine/interop/sudokupad_global.ts";

// A 4x4 Latin square with 2x2 boxes.
const grid = [
    [1, 2, 3, 4],
    [3, 4, 1, 2],
    [2, 1, 4, 3],
    [4, 3, 2, 1],
];
const id = (r: number, c: number) => `r${r + 1}c${c + 1}`;
const solution: Record<string, number> = {};
grid.forEach((row, r) => row.forEach((v, c) => (solution[id(r, c)] = v)));
const run = (rulesText: string, box?: { boxWidth: number; boxHeight: number }) =>
    globalRules({
        size: 4,
        solution,
        rulesText,
        cellAt: (r, c) => (r >= 0 && c >= 0 && r < 4 && c < 4 ? id(r, c) : undefined),
        box: box ?? { boxWidth: 2, boxHeight: 2 },
    });

describe("global rules named by the rules text", () => {
    it("adds nothing when the text names nothing", () => {
        expect(run("Normal sudoku rules apply.")).toEqual({ specs: [], warnings: [] });
    });

    it("adds a rule that the text names and the solution obeys", () => {
        // Only some cells are known, and none of the ones a king's step apart match.
        const r = globalRules({
            size: 4,
            solution: { r1c1: 1, r2c2: 2, r3c3: 3 },
            rulesText: "Anti-King: cells a king's move apart differ.",
            cellAt: (row, col) => (row >= 0 && col >= 0 && row < 4 && col < 4 ? id(row, col) : undefined),
        });
        expect(r.specs).toEqual([{ use: "antiking" }]);
    });

    it("leaves out anti-king when two cells a king's step apart match", () => {
        // r2c2 and r3c3 are both 4 in the full solution.
        const r = run("Anti-King: cells a king's move apart differ.");
        expect(r.specs).toEqual([]);
    });

    it("leaves out a rule that the stored solution breaks, and says so", () => {
        // 1 and 2 are neighbours in row 1, so the solution is not non-consecutive.
        const r = run("Non-consecutive: neighbours are never consecutive.");
        expect(r.specs).toEqual([]);
        expect(r.warnings[0]).toContain("breaks it");
    });

    it("checks the knight's move", () => {
        // r1c1 = 1 and r3c2 = 1 are a knight's move apart.
        const r = run("Anti-knight rules apply.");
        expect(r.specs).toEqual([]);
        expect(r.warnings[0]).toContain("breaks it");
    });

    it("reads disjoint groups from the position inside the box", () => {
        // The top left cell of each box holds 1, 3, 2, 4: all different.
        expect(run("Disjoint groups apply.").specs).toEqual([{ use: "disjointgroups" }]);
        expect(run("Disjoint groups apply.", undefined).warnings[0]).toContain("added");
    });

    it("reads a rule that neighbours may not sum to a number", () => {
        const text = "No7: Orthogonally connected cells may not sum to 7.";
        // Row 1 is 1 2 3 4, row 2 is 3 4 1 2: 3+4 sits in row 2, and 3+4 = 7 breaks the rule.
        expect(run(text).specs).toEqual([]);
        expect(run(text).warnings[0]).toContain("breaks it");
        const sparse = globalRules({
            size: 4,
            solution: { r1c1: 1, r1c2: 2, r2c1: 3 },
            rulesText: text,
            cellAt: (row, col) => (row >= 0 && col >= 0 && row < 4 && col < 4 ? id(row, col) : undefined),
        });
        expect(sparse.warnings[0]).toContain("added");
        expect(sparse.specs.length).toBe(24);
    });

    it("does not add a rule that the puzzle already has", () => {
        const r = globalRules({
            size: 4,
            solution: { r1c1: 1 },
            rulesText: "Disjoint groups apply.",
            cellAt: () => undefined,
            box: { boxWidth: 2, boxHeight: 2 },
            have: new Set(["disjointgroups"]),
        });
        expect(r.specs).toEqual([]);
    });
});
