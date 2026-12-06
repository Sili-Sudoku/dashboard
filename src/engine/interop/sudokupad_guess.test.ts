import { describe, expect, it } from "vitest";

import { guessLineKind } from "@/engine/interop/sudokupad_guess.ts";

// An original 6x6 solution, row by row.
const SOLUTION = "123456456123231564564231312645645312";
const solution = Object.fromEntries(
    [...SOLUTION].map((d, i) => [`r${Math.floor(i / 6) + 1}c${(i % 6) + 1}`, Number(d)]),
);
const boxOf = (id: string) => {
    const [, r, c] = /^r(\d)c(\d)$/.exec(id) as RegExpExecArray;
    return `${Math.floor((Number(r) - 1) / 2)}:${Math.floor((Number(c) - 1) / 3)}`;
};
const opts = (rulesText = "") => ({ size: 6, solution, whisperMin: 3, boxOf, bulbs: new Set<string>(), rulesText });
const row = (r: number, from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => `r${r}c${from + i}`);

describe("guessLineKind", () => {
    it("takes the rule that every line of the colour satisfies", () => {
        // 1 2 3 4 5 6 fits a zipper line (every pair makes 7), a renban line and a thermometer. The zipper line comes
        // first because it removes the most grids.
        const guess = guessLineKind([{ cells: row(1, 1, 6) }], opts());
        expect(guess?.kind).toBe("zipper");
        expect(guess?.alsoFits).toEqual(expect.arrayContaining(["renban", "thermo"]));
    });

    it("lets the rules text choose among rules that fit", () => {
        expect(guessLineKind([{ cells: row(1, 1, 6) }], opts("The purple lines are thermometers."))?.kind).toBe(
            "thermo",
        );
    });

    it("does not guess when one line of the colour breaks the rule", () => {
        // The second line holds 1 4 3 5, which fits none of the rules, so a colour that has both lines has no rule.
        const lines = [{ cells: row(1, 1, 6) }, { cells: ["r1c1", "r2c1", "r3c2", "r4c1"] }];
        expect(guessLineKind(lines, opts("Thermometers: the lines."))).toBeUndefined();
    });

    it("needs no rules text: the rule that fits is used, the strictest first", () => {
        expect(
            guessLineKind([{ cells: row(1, 1, 2) }], opts("A digit on a line is the average of the ends."))?.kind,
        ).toBe("parity");
    });

    it("finds entropic, modular and zipper lines", () => {
        const kindOf = (digits: number[]) => {
            const cells = digits.map((_, i) => `r1c${i + 1}`);
            const sol = Object.fromEntries(digits.map((d, i) => [cells[i], d]));
            return guessLineKind([{ cells }], { ...opts(), solution: sol })?.kind;
        };
        // Every three in a row hold a low (1-2), a middle (3-4) and a high (5-6) digit. 2+6 and 3+4 differ, so no zipper.
        expect(kindOf([2, 3, 5, 1, 4, 6])).toBe("entropic");
        // Every three in a row hold each remainder mod 3 once. 3 is not 1+5 or 2+4, so it is no zipper line either.
        expect(kindOf([1, 2, 3, 4, 5])).toBe("modular");
        // 1+5 and 2+4 are both 6.
        expect(kindOf([1, 2, 4, 5])).toBe("zipper");
    });

    it("finds a palindrome", () => {
        const rows = { ...solution, r1c1: 1, r1c2: 2, r1c3: 1 };
        const guess = guessLineKind([{ cells: ["r1c1", "r1c2", "r1c3"] }], { ...opts(), solution: rows });
        expect(guess?.kind).toBe("palindrome");
    });
});

describe("guessLineKind: parity, close whispers and double arrows", () => {
    const sol = (digits: number[]) => ({
        cells: digits.map((_, i) => `r1c${i + 1}`),
        solution: Object.fromEntries(digits.map((d, i) => [`r1c${i + 1}`, d])),
    });
    const kindOf = (digits: number[], extra: { closeMax?: number } = {}) => {
        const { cells, solution: s } = sol(digits);
        return guessLineKind([{ cells }], { ...opts(), solution: s, ...extra })?.kind;
    };

    it("finds a parity line on a 6x6 grid", () => {
        expect(kindOf([2, 3, 4, 5, 2])).toBe("parity");
    });

    it("reads a close whisper only when the text gives the limit", () => {
        expect(kindOf([2, 2, 3, 3, 4, 3], { closeMax: 1 })).toBe("closeWhisper");
        expect(kindOf([2, 2, 3, 3, 4, 3])).not.toBe("closeWhisper");
    });

    it("finds a double arrow: the ends are circles that sum to the digits between", () => {
        expect(kindOf([3, 1, 1, 2, 1])).toBe("doubleArrow"); // 3+1 = 1+1+2
    });
});
