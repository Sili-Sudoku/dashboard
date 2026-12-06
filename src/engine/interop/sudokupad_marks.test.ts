import { describe, expect, it } from "vitest";
import { guessMarks } from "@/engine/interop/sudokupad_marks.ts";

// Row 1: 1 4 2 5; row 2: 3 6 1 2 (a made-up board is enough: only digits and neighbours matter).
const solution: Record<string, number> = {
    r1c1: 1,
    r1c2: 4,
    r1c3: 2,
    r1c4: 5,
    r2c1: 3,
    r2c2: 6,
    r2c3: 1,
    r2c4: 2,
};
const neighbors = (id: string): string[] => {
    const [r, c] = [Number(id[1]), Number(id[3])];
    return [`r${r - 1}c${c}`, `r${r + 1}c${c}`, `r${r}c${c - 1}`, `r${r}c${c + 1}`].filter((n) => n in solution);
};
const run = (marks: { key: string; cells: string[] }[], rulesText = "") =>
    guessMarks(marks, { solution, neighbors, rulesText });

describe("guessMarks", () => {
    it("reads letters that share a digit as clones", () => {
        // r1c1 and r2c3 both hold 1.
        expect(run([{ key: "A", cells: ["r1c1", "r2c3"] }])?.kind).toBe("clone");
    });

    it("reads cells smaller than all their neighbours as minimum", () => {
        // r1c1 (1) has neighbours 4 and 3. r2c3 (1) has neighbours 2, 6 and 2.
        const guess = run([{ key: "x", cells: ["r1c1", "r2c3"] }]);
        expect(guess?.kind).toBe("clone"); // they also hold the same digit: the strictest rule that fits
        expect(guess?.alsoFits).toContain("minimum");
        expect(
            run([{ key: "x", cells: ["r1c1", "r2c3"] }], "Minimum: marked cells are smaller than all neighbours.")
                ?.kind,
        ).toBe("minimum");
    });

    it("reads cells larger than all their neighbours as maximum", () => {
        // r2c2 (6) beats 4, 1 and 2... and r1c4 (5) beats 2 and 2.
        expect(run([{ key: "x", cells: ["r2c2", "r1c4"] }])?.kind).toBe("maximum");
    });

    it("does not guess from a single cell unless the text names the rule", () => {
        expect(run([{ key: "x", cells: ["r2c2"] }])).toBeUndefined();
        expect(
            run([{ key: "x", cells: ["r2c2"] }], "Maximum: a marked cell is larger than its neighbours.")?.kind,
        ).toBe("maximum");
    });

    it("reads all even cells as even and finds no rule for cells that fit none", () => {
        expect(run([{ key: "x", cells: ["r1c2", "r2c2", "r1c3"] }])?.kind).toBe("even");
        // 1 and 4 differ in parity, are not equal, and 4 is not smaller or larger than all its neighbours.
        expect(run([{ key: "x", cells: ["r1c1", "r1c2"] }])).toBeUndefined();
    });

    it("reads indexing: a marked cell says where the digit of its column (or row) goes", () => {
        const at = (row: number, col: number) => (`r${row}c${col}` in solution ? `r${row}c${col}` : undefined);
        const position = (id: string): [number, number] => [Number(id[1]), Number(id[3])];
        const index = (cell: string, kinds: ("columnIndex" | "rowIndex")[]) =>
            guessMarks([{ key: "red", cells: [cell] }], {
                solution,
                neighbors,
                rulesText: "Indexing: shaded cells place the digit of their column.",
                kinds,
                position,
                cellAt: at,
            })?.kind;
        // r2c3 holds 1, so the 3 (its column) is in column 1 of row 2: r2c1 is 3.
        expect(index("r2c3", ["columnIndex", "rowIndex"])).toBe("columnIndex");
        // r1c3 holds 2, so the 1 (its row) is in row 2 of column 3: r2c3 is 1.
        expect(index("r1c3", ["columnIndex", "rowIndex"])).toBe("rowIndex");
        // r1c4 holds 5: there is no column 5.
        expect(index("r1c4", ["columnIndex", "rowIndex"])).toBeUndefined();
    });
});
