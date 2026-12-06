import { describe, expect, it } from "vitest";
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { solve } from "@/engine/runtime/solver.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

const compile = (constraints: unknown[], size = 4, givens: Record<string, number> = {}): CompiledPuzzle => {
    const rows = Array.from({ length: size }, (_, i) => ["allDifferent", ["cells", `row:${i}`]]);
    const cols = Array.from({ length: size }, (_, i) => ["allDifferent", ["cells", `col:${i}`]]);
    const result = compilePuzzle({
        version: 1,
        metadata: { id: "t", title: "t" },
        geometry: { type: "grid", width: size, height: size },
        domain: { values: Array.from({ length: size }, (_, i) => i + 1) },
        givens,
        constraints: [...rows, ...cols, ...constraints],
    } as Parameters<typeof compilePuzzle>[0]);
    if (result instanceof Error) throw result;
    return result;
};

const sum = (cells: string[]) => ["sum", ["cells", cells]];

describe("solver propagation", () => {
    it("uses a sum to settle cells before they are all placed", async () => {
        // The bounds may only remove values that no solution uses: the open board still has many solutions.
        const puzzle = compile([["==", sum(["r1c1", "r1c2"]), 3]], 4, { r2c1: 2, r2c2: 1 });
        const result = await solve(puzzle, { maxMs: 5000 });
        expect(result.status).toBe("multiple");
        expect(result.solution).toBeDefined();
        const s = result.solution!;
        expect(s.r1c1 + s.r1c2).toBe(3);
    });

    it("finds no solution when sums contradict", async () => {
        const puzzle = compile([
            ["==", sum(["r1c1", "r1c2"]), 3],
            ["==", sum(["r1c1", "r1c2"]), 7],
        ]);
        expect((await solve(puzzle)).status).toBe("none");
    });

    it("prunes a sum that equals another sum", async () => {
        // r1c1+r1c2 == r2c1+r2c2 with a row of 1,2 above and 3,4 below cannot hold.
        const puzzle = compile([["==", sum(["r1c1", "r1c2"]), sum(["r2c1", "r2c2"])]], 4, {
            r1c1: 1,
            r1c2: 2,
            r2c1: 3,
            r2c2: 4,
        });
        expect((await solve(puzzle)).status).toBe("none");
    });

    it("treats a sum equal to a cell (an arrow) as an equation both ways", async () => {
        const puzzle = compile([["==", sum(["r1c2", "r1c3"]), ["value", "r1c1"]]], 4, { r1c1: 4, r1c2: 1 });
        const result = await solve(puzzle, { maxMs: 5000 });
        expect(result.solution?.r1c3).toBe(3);
    });

    it("enumerates a constraint that is not a sum", async () => {
        // Two cells that differ by exactly 3 in a 4x4: they are (1,4) or (4,1).
        const puzzle = compile(
            [
                [
                    "or",
                    ["==", ["-", ["value", "r1c1"], ["value", "r1c2"]], 3],
                    ["==", ["-", ["value", "r1c2"], ["value", "r1c1"]], 3],
                ],
            ],
            4,
            { r1c1: 1 },
        );
        const result = await solve(puzzle, { maxMs: 5000 });
        expect(result.solution?.r1c2).toBe(4);
    });

    it("solves a little killer puzzle with no givens that the search used to give up on", async () => {
        const diag = (cells: string[], value: number) => ["==", sum(cells), value];
        const puzzle = compilePuzzle({
            version: 1,
            metadata: { id: "lk", title: "lk" },
            geometry: { type: "grid", width: 6, height: 6, boxWidth: 3, boxHeight: 2 },
            domain: { values: [1, 2, 3, 4, 5, 6] },
            constraints: [
                ...Array.from({ length: 6 }, (_, i) => ["allDifferent", ["cells", `row:${i}`]]),
                ...Array.from({ length: 6 }, (_, i) => ["allDifferent", ["cells", `col:${i}`]]),
                ...Array.from({ length: 6 }, (_, i) => ["allDifferent", ["cells", `box:${i}`]]),
                diag(["r1c4", "r2c3", "r3c2", "r4c1"], 5),
                diag(["r6c3", "r5c4", "r4c5", "r3c6"], 23),
                diag(["r4c6", "r3c5", "r2c4", "r1c3"], 7),
                diag(["r4c1", "r5c2", "r6c3"], 13),
                diag(["r2c6", "r3c5", "r4c4", "r5c3", "r6c2"], 13),
            ],
        } as Parameters<typeof compilePuzzle>[0]);
        if (puzzle instanceof Error) throw puzzle;
        const result = await solve(puzzle, { maxMs: 5000 });
        expect(result.status).toBe("unique");
        expect(result.solution?.r1c1).toBe(6);
    });

    it("settles a skyscraper clue before the line is placed", async () => {
        // A 4x4 with the clue 4 from the left of row 1: the row has to read 1 2 3 4.
        const puzzle = compile([["==", ["visible", ["cells", ["r1c1", "r1c2", "r1c3", "r1c4"]]], 4]]);
        const result = await solve(puzzle, { maxMs: 5000 });
        expect(result.status).toBe("multiple");
        expect([result.solution?.r1c1, result.solution?.r1c2, result.solution?.r1c3, result.solution?.r1c4]).toEqual([
            1, 2, 3, 4,
        ]);
    });

    it("finds no solution when a skyscraper clue cannot be met", async () => {
        // The clue 1 on both ends of a row cannot hold: one end sees the 4, but so does the other.
        const row = ["r1c1", "r1c2", "r1c3", "r1c4"];
        const puzzle = compile([
            ["==", ["visible", ["cells", row]], 1],
            ["==", ["visible", ["cells", [...row].reverse()]], 1],
        ]);
        expect((await solve(puzzle)).status).toBe("none");
    });

    it("reads the clue of a skyscraper from a cell", async () => {
        const row = ["r1c1", "r1c2", "r1c3", "r1c4"];
        const puzzle = compile([["==", ["visible", ["cells", row]], ["value", "r2c1"]]], 4, {
            r1c1: 1,
            r1c2: 2,
            r1c3: 3,
        });
        const result = await solve(puzzle, { maxMs: 5000 });
        expect(result.solution?.r2c1).toBe(4);
    });

    it("counts a digit in a set of cells: none of them, or exactly as many as it says", async () => {
        const held = ["count", ["cells", ["r1c1", "r1c2", "r1c3", "r1c4"]], ["==", "$", 2]];
        // The circles hold 2 and 2... but row 1 has no repeats, so a count of 2 cannot be met, and the 2 must go.
        const none = compile([["or", ["==", held, 0], ["==", held, 2]]], 4, { r1c1: 2 });
        expect((await solve(none)).status).toBe("none");
        // With no 2 anywhere in the circles, the rule holds as 0, so the other cells are left to the sudoku.
        const zero = compile([["or", ["==", held, 0], ["==", held, 1]]], 4, { r1c1: 2, r1c2: 1, r1c3: 3, r1c4: 4 });
        expect((await solve(zero)).status).toBe("multiple");
    });
});
