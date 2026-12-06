import { describe, expect, it } from "vitest";
import { classicSudoku } from "@/engine/puzzles/classic_sudoku.ts";
import { largeDemo } from "@/engine/puzzles/large_demo.ts";
import { miniSudoku } from "@/engine/puzzles/mini_sudoku.ts";
import { MAX_INPUT_BYTES, validatePuzzle } from "@/tools/validate_puzzle.ts";

const json = (value: unknown) => JSON.stringify(value);

describe("validatePuzzle", () => {
    it("accepts a puzzle with one solution", async () => {
        expect(await validatePuzzle(json(classicSudoku))).toEqual({ valid: true, solutions: "one", errors: [] });
    });

    it("accepts a puzzle with many solutions and says so", async () => {
        const open = { ...miniSudoku, solution: undefined, givens: {} };
        expect(await validatePuzzle(json(open))).toEqual({ valid: true, solutions: "many", errors: [] });
    });

    it("rejects a puzzle with no solution", async () => {
        const clash = { ...miniSudoku, solution: undefined, givens: { r1c1: 1, r1c2: 1 } };
        const verdict = await validatePuzzle(json(clash));
        expect(verdict.valid).toBe(false);
        expect(verdict.solutions).toBe("none");
    });

    it("rejects malformed input without throwing", async () => {
        for (const text of ["", "{", "[]", "null", json({ version: 1 })]) {
            const verdict = await validatePuzzle(text);
            expect(verdict.valid).toBe(false);
            expect(verdict.errors.length).toBeGreaterThan(0);
        }
    });

    it("rejects input over the byte cap", async () => {
        const verdict = await validatePuzzle(" ".repeat(MAX_INPUT_BYTES + 1));
        expect(verdict).toMatchObject({ valid: false, errors: ["the puzzle is too large"] });
    });

    it("reports a solver timeout as undecided, not as a bad puzzle", async () => {
        const verdict = await validatePuzzle(json(largeDemo), { maxMs: 1 });
        expect(verdict).toMatchObject({ valid: false, solutions: "unknown" });
        expect(verdict.errors[0]).toContain("time limit");
    });
});
