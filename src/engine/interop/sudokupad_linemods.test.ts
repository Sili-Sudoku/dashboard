import { describe, expect, it } from "vitest";
import { delimitedCounting, lineModifiers } from "@/engine/interop/sudokupad_linemods.ts";

// A 4x4 board: rows 1 2 3 4 / 3 4 1 2 / 2 1 4 3 / 4 3 2 1.
const solution: Record<string, number> = {};
[
    [1, 2, 3, 4],
    [3, 4, 1, 2],
    [2, 1, 4, 3],
    [4, 3, 2, 1],
].forEach((row, r) => row.forEach((v, c) => (solution[`r${r + 1}c${c + 1}`] = v)));
const run = (cells: string[][], rulesText: string) =>
    lineModifiers(
        cells.map((c) => ({ cells: c })),
        { size: 4, solution, rulesText },
    );

describe("lineModifiers", () => {
    it("bans the digit N on a line of length N when the solution agrees", () => {
        // r1c1..r1c3 (1 2 3) holds a 3 on a line of length 3; r2c1..r2c2 (3 4) is fine.
        const bad = run([["r1c1", "r1c2", "r1c3"]], "A line of length N must not contain the digit N.");
        expect(bad.rules).toEqual([]);
        expect(bad.warnings[0]).toMatch(/breaks it/);
        const good = run([["r2c1", "r2c2"]], "A line with length N must NOT include the digit N.");
        expect(good.rules).toHaveLength(2);
        expect(good.carriesPlainLines).toBe(false);
    });

    it("reads a fixed line sum and equal line sums, and says they carry plain lines", () => {
        const fixed = run(
            [
                ["r1c1", "r1c4"],
                ["r2c1", "r2c2"],
            ],
            "The digits on each line sum to 5.",
        );
        expect(fixed.rules).toHaveLength(0); // 1+4 = 5 but 3+4 = 7
        const ok = run(
            [
                ["r1c1", "r1c4"],
                ["r2c2", "r2c3"],
            ],
            "The digits on each line sum to 5.",
        );
        expect(ok.rules).toHaveLength(2);
        expect(ok.carriesPlainLines).toBe(true);
        const same = run(
            [
                ["r1c1", "r1c4"],
                ["r2c2", "r2c3"],
                ["r3c2", "r3c3"],
            ],
            "All lines have the same sum.",
        );
        expect(same.rules).toHaveLength(2);
    });

    it("reads one parity along a line only when the solution has it", () => {
        const text = "Digits on the same line have the same parity.";
        expect(run([["r1c1", "r1c3"]], text).rules).toHaveLength(1); // 1 and 3
        expect(run([["r1c1", "r1c2"]], text).rules).toEqual([]); // 1 and 2
    });

    it("reads triple-sum lines: among any three neighbours, two add up to the third", () => {
        // 1 2 3 4: (1,2,3) 1+2=3 and (2,3,4) has no pair that adds up to the third. 3 4 1 2 fails the same way.
        const text = "Triple-Sum Line: for every 3 adjacent digits, 2 of them sum to the third.";
        expect(run([["r1c1", "r1c2", "r1c3"]], text).rules).toHaveLength(1);
        expect(run([["r1c1", "r1c2", "r1c3", "r1c4"]], text).rules).toEqual([]);
    });

    it("reads antagonist lines: no digit is on lines of both colours", () => {
        const colored = (
            a: string[],
            b: string[],
            text = "Antagonist lines: a digit on a blue line can't be on a red one.",
        ) =>
            lineModifiers(
                [
                    { cells: a, color: "blue" },
                    { cells: b, color: "red" },
                ],
                { size: 4, solution, rulesText: text },
            );
        // 1 2 and 3 4 share no digit; 1 2 and 2 1 (r1c2 and r3c2) share them.
        expect(colored(["r1c1", "r1c2"], ["r1c3", "r1c4"]).rules).toHaveLength(4);
        expect(colored(["r1c1", "r1c2"], ["r3c2", "r3c3"]).rules).toEqual([]);
    });

    it("reads index lines: the digit in the Nth cell is the position of the digit N", () => {
        const text = "Index Lines: the digit in the Nth cell along the line is where the digit N appears.";
        // Row 2 is 3 4 1 2: the 1st cell says 3 and the 3rd cell is 1, and so on. Four cells, four digits each.
        const good = run([["r2c1", "r2c2", "r2c3", "r2c4"]], text);
        expect(good.rules).toHaveLength(16);
        // Two cells holding 2 and 3: a 3 cannot be a position on a line of two cells.
        expect(run([["r1c2", "r1c3"]], text).rules).toEqual([]);
        // Two lines over the same cells (an outline under a line) make the rules once.
        expect(
            run(
                [
                    ["r2c1", "r2c2", "r2c3", "r2c4"],
                    ["r2c1", "r2c2", "r2c3", "r2c4"],
                ],
                text,
            ).rules,
        ).toHaveLength(16);
    });

    it("does nothing when the text names nothing", () => {
        expect(run([["r1c1", "r1c2"]], "Normal sudoku rules apply.")).toEqual({
            rules: [],
            warnings: [],
            carriesPlainLines: false,
        });
    });
});

describe("delimitedCounting", () => {
    const text = "Delimited Counting: the digit in the yellow circle says how many times it appears on the line.";
    it("adds a rule per digit when the solution agrees", () => {
        // r1c1..r1c4 = 1 2 3 4: the circle on r1c1 holds 1, and there is one 1 on the line.
        const out = delimitedCounting([{ cells: ["r1c1", "r1c2", "r1c3", "r1c4"] }], ["r1c1"], {
            size: 4,
            solution,
            rulesText: text,
        });
        expect(out.rules).toHaveLength(4);
    });

    it("adds nothing when the solution breaks it, or the text does not name it", () => {
        // r2c1..r2c3 = 3 4 1: the circle on r2c1 holds 3, but the line has one 3.
        const line = [{ cells: ["r2c1", "r2c2", "r2c3"] }];
        expect(delimitedCounting(line, ["r2c1"], { size: 4, solution, rulesText: text }).rules).toEqual([]);
        expect(delimitedCounting(line, ["r2c3"], { size: 4, solution, rulesText: "Normal rules." }).rules).toEqual([]);
    });
});
