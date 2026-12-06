import { describe, expect, it } from "vitest";
import { extraFpuzRules, joinPieces } from "@/engine/interop/sudokupad_fpuz.ts";

// A 4x4 solution, row by row.
const solution: Record<string, number> = {};
[
    [1, 3, 2, 4],
    [2, 4, 1, 3],
    [3, 1, 4, 2],
    [4, 2, 3, 1],
].forEach((row, r) => row.forEach((v, c) => (solution[`r${r + 1}c${c + 1}`] = v)));

const run = (src: Record<string, unknown>, rulesText = "") =>
    extraFpuzRules(src, { size: 4, solution, rulesText, boxOf: (c) => String(Number(/c(\d)/.exec(c)?.[1]) > 2) });

const names = (r: ReturnType<typeof run>) => [...new Set(r.rules.map((x) => (x as { name?: string }).name))];

describe("extra f-puzzles clue types", () => {
    it("reads renban, whispers, nabner and region sum lines by their key", () => {
        const r = run({
            renban: [{ lines: [["R1C1", "R1C2", "R1C3"]] }],
            whispers: [{ lines: [["R1C1", "R1C2"]] }],
            nabner: [{ lines: [["R1C1", "R1C2"]] }],
            regionsumline: [{ lines: [["R1C1", "R1C2", "R1C3", "R1C4"]] }],
        });
        expect(names(r)).toEqual(["Renban line", "German whispers", "Nabner line", "Region sum line"]);
        expect(r.objects).toHaveLength(4);
    });

    it("uses the difference that the rules state for whispers", () => {
        const r = run({ whispers: [{ lines: [["R1C1", "R1C2"]] }] }, "A difference of at least 2 on a whisper.");
        expect(JSON.stringify(r.rules)).toContain('">=",["-",["value","r1c1"],["value","r1c2"]],2');
    });

    it("ignores a drawn line whose rule has its own key", () => {
        const r = run({
            renban: [{ lines: [["R1C1", "R1C2", "R1C3"]] }],
            line: [{ lines: [["R1C1", "R1C2", "R1C3"]], outlineC: "#F067F0", fromConstraint: "Renban" }],
        });
        expect(r.warnings).toEqual([]);
        expect(r.objects).toHaveLength(1);
    });

    it("reads a plain coloured line by the rule that the solution fits", () => {
        // 1,3,2,4 along row 1 is a renban only for the first three cells (1,3,2); a nabner fails (3,2 are neighbours).
        const r = run({ line: [{ lines: [["R1C1", "R1C2", "R1C3"]], outlineC: "#aa00aa" }] }, "Purple renban lines.");
        expect(r.warnings[0]).toContain('read as "renban"');
        expect(names(r)).toEqual(["Renban line"]);
    });

    it("leaves out a coloured line when there is no stored solution to ask", () => {
        const r = extraFpuzRules(
            { line: [{ lines: [["R1C1", "R1C2", "R1C3", "R1C4"]], outlineC: "#00aa00" }] },
            { size: 4, rulesText: "", boxOf: () => "x" },
        );
        expect(r.warnings[0]).toContain("left out");
        expect(r.rules).toEqual([]);
    });

    it("reads digits written on a corner as anti-quadruples when the solution never uses them there", () => {
        // The cells around the middle corner hold 4,1,1,4: a 2 or a 3 is never there.
        const r = run({ text: [{ cells: ["R2C2", "R2C3", "R3C2", "R3C3"], value: "23" }] });
        expect(r.warnings[0]).toContain("anti-quadruples");
        expect(r.rules).toHaveLength(2);
    });

    it("does not read the digits as anti-quadruples when the solution uses one of them", () => {
        const r = run({ text: [{ cells: ["R2C2", "R2C3", "R3C2", "R3C3"], value: "14" }] });
        expect(r.warnings).toEqual([]);
        expect(r.rules).toEqual([]);
    });

    it("reads numbers outside the grid as the outside rule that the solution fits", () => {
        // Row 1 is 1 3 2 4. Seen from the left, a skyscraper count is 3 (1, 3, 4); the X-sum is 1 (the first digit is 1).
        const r = run({ text: [{ cells: ["R1C0"], value: "3" }] });
        expect(r.warnings[0]).toContain('"skyscraper"');
        expect(r.rules.length).toBeGreaterThan(0);
        const none = run({ text: [{ cells: ["R1C0"], value: "9" }] });
        expect(none.warnings[0]).toContain("fit no rule");
    });

    it("reads labelled cages by the rule that fits their numbers and skips messages", () => {
        const r = run({
            cage: [
                { value: "4", cells: ["R1C1", "R1C2"] },
                { value: "msgcorrect: well done", cells: ["R1C1"] },
            ],
        });
        expect(r.warnings[0]).toContain("sum");
        expect(names(r)).toContain("Cage sum");
        expect(r.objects).toHaveLength(1);
    });

    it("joins the pieces of one line that meet at their ends, in either direction", () => {
        const joined = joinPieces([
            ["r1c1", "r1c2"],
            ["r1c3", "r1c2"],
            ["r1c3", "r1c4", "r1c5"],
        ]);
        expect(joined).toEqual([["r1c1", "r1c2", "r1c3", "r1c4", "r1c5"]]);
    });

    it("does not join pieces at a cell where three of them end", () => {
        const pieces = [
            ["r1c1", "r1c2"],
            ["r1c2", "r1c3"],
            ["r1c2", "r2c2"],
        ];
        expect(joinPieces(pieces)).toHaveLength(3);
    });

    it("counts the pieces of one drawn line as one line", () => {
        const r = run({
            line: [
                { lines: [["R1C1", "R1C2"]], outlineC: "#aa00aa" },
                { lines: [["R1C2", "R1C3", "R1C4"]], outlineC: "#aa00aa" },
            ],
        });
        expect(r.warnings[0]).toContain("1 line(s)");
    });
});
