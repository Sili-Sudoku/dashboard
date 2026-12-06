import { describe, expect, it } from "vitest";
import { dotRules } from "@/engine/interop/sudokupad_dots.ts";

// 1 2 / 3 4, plus a second row of cells below: 4 3 / 2 1.
const solution = { a: 1, b: 2, c: 3, d: 4, e: 4, f: 3, g: 2, h: 1 };
const centre = { text: "10", cells: ["a", "b", "c", "d"] };

describe("dotRules", () => {
    it("reads a number as a sum when the rules name sum dots and the solution agrees", () => {
        const out = dotRules([centre], {
            solution,
            rulesText: "Sum Dots: the number is the sum of the cells it touches.",
        });
        expect(out.rules).toEqual([{ name: "Sum dot", expr: ["==", ["sum", ["cells", ["a", "b", "c", "d"]]], 10] }]);
        expect(out.specs).toEqual([]);
    });

    it("leaves a dot out when its number is not the sum", () => {
        const out = dotRules([{ ...centre, text: "9" }], { solution, rulesText: "Sum dots." });
        expect(out.rules).toEqual([]);
        expect(out.warnings.join()).toMatch(/left out/);
    });

    it("reads a number as a quadruple when the rules name quadruples", () => {
        const out = dotRules([{ text: "12", cells: ["a", "b", "c", "d"] }], {
            solution,
            rulesText: "Quadruples: the digits appear around the dot.",
        });
        expect(out.specs).toEqual([{ use: "quadruple", cells: ["a", "b", "c", "d"], values: [1, 2] }]);
        expect(out.rules).toEqual([]);
    });

    it("reads a dot that is both when the text says both and the solution agrees", () => {
        const out = dotRules([{ text: "10", cells: ["a", "b", "c", "d"] }], {
            solution,
            rulesText: "Sum dots. Quadruples. Every dot is both.",
        });
        // 10 as a quadruple needs a 1 and a 0: the 0 is nowhere, so only the sum fits.
        expect(out.rules).toHaveLength(1);
        expect(out.specs).toEqual([]);
    });

    it("reads letters as ciphered sums: one letter one sum, two letters two sums", () => {
        const dots = [
            { text: "A", cells: ["a", "b"] }, // 3
            { text: "A", cells: ["g", "h"] }, // 3
            { text: "B", cells: ["c", "d"] }, // 7
        ];
        const out = dotRules(dots, { solution, rulesText: "Ciphered Sum Dots: letters hide sums." });
        expect(out.rules.map((r) => (r.expr as unknown[])[0])).toEqual(["==", "!="]);
        // Two different letters with one sum do not fit.
        const bad = dotRules([dots[0], { text: "B", cells: ["g", "h"] }], {
            solution,
            rulesText: "Ciphered sum dots.",
        });
        expect(bad.rules).toEqual([]);
    });
});
