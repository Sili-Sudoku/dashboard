import { describe, expect, it } from "vitest";

import { fitsOutside, guessOutsideKind, outsideRules, type OutsideClue } from "@/engine/interop/sudokupad_outside.ts";

describe("fitsOutside", () => {
    it("skyscraper: counts the towers that can be seen", () => {
        expect(fitsOutside("skyscraper", 3, [1, 3, 2, 4])).toBe(true);
        expect(fitsOutside("skyscraper", 4, [1, 3, 2, 4])).toBe(false);
        expect(fitsOutside("skyscraper", 1, [4, 2, 3, 1])).toBe(true);
    });

    it("x-sum: the first digit says how many digits are added", () => {
        expect(fitsOutside("xsum", 4, [2, 2, 3, 1])).toBe(true); // 2+2
        expect(fitsOutside("xsum", 5, [2, 2, 3, 1])).toBe(false);
    });

    it("numbered rooms: the clue is the digit in the position that the first digit names", () => {
        expect(fitsOutside("numberedRooms", 3, [3, 1, 3, 2])).toBe(true); // the 3rd digit
        expect(fitsOutside("numberedRooms", 1, [3, 1, 3, 2])).toBe(false);
    });

    it("sandwich: the digits between 1 and the largest digit are added", () => {
        expect(fitsOutside("sandwich", 5, [1, 2, 3, 4])).toBe(true); // 2+3 between the 1 and the 4
        expect(fitsOutside("sandwich", 4, [1, 2, 3, 4])).toBe(false);
        expect(fitsOutside("sandwich", 5, [4, 2, 3, 1])).toBe(true); // the same, from the other end
    });
});

describe("fitsOutside: sums up to a marker digit", () => {
    it("beforeOne: the digits before the 1 are added", () => {
        expect(fitsOutside("beforeOne", 10, [2, 3, 5, 1, 6, 4])).toBe(true);
        expect(fitsOutside("beforeOne", 0, [1, 3, 2])).toBe(true);
        expect(fitsOutside("beforeOne", 9, [2, 3, 5, 1, 6, 4])).toBe(false);
    });

    it("beforeTop: the digits before the largest digit are added", () => {
        expect(fitsOutside("beforeTop", 3, [1, 2, 4, 3])).toBe(true);
        expect(fitsOutside("beforeTop", 4, [1, 2, 4, 3])).toBe(false);
    });

    it("parityParty: the sum runs up to and including the first change of parity", () => {
        expect(fitsOutside("parityParty", 9, [2, 4, 3, 1])).toBe(true); // 2+4+3
        expect(fitsOutside("parityParty", 3, [1, 2, 5, 4])).toBe(true); // 1+2
        expect(fitsOutside("parityParty", 5, [1, 3, 5, 1])).toBe(false); // no change at all
    });

    it("xsumOrSandwich: a clue is an x-sum or a sandwich", () => {
        expect(fitsOutside("xsumOrSandwich", 4, [2, 2, 3, 1])).toBe(true); // an x-sum
        expect(fitsOutside("xsumOrSandwich", 5, [1, 2, 3, 4])).toBe(true); // a sandwich
        expect(fitsOutside("xsumOrSandwich", 9, [1, 2, 3, 4])).toBe(false);
    });
});

describe("guessOutsideKind", () => {
    const clue = (cell: string, line: string[]): OutsideClue => ({ cell, line, side: "top" });
    const solution = { o1: 3, a: 1, b: 3, c: 2, d: 4 };
    const clues = [clue("o1", ["a", "b", "c", "d"])];

    it("takes the rule that fits, and lets the rules text choose between the ones that do", () => {
        // The clue 3 on 1 3 2 4 is a skyscraper (1, 3 and 4 are seen) and an x-sum (the first digit 1 gives 1, not 3).
        expect(guessOutsideKind(clues, solution, "")?.kind).toBe("skyscraper");
    });

    it("gives nothing when no rule fits", () => {
        expect(guessOutsideKind([clue("o1", ["a", "b", "c", "d"])], { ...solution, o1: 2 }, "")).toBeUndefined();
    });

    it("applies both rules when the text says the clues are both", () => {
        // 4 2 3 1 with the clue 1: one skyscraper is seen, and the 4th digit (the first digit says 4) is 1.
        const both = { o1: 1, a: 4, b: 2, c: 3, d: 1 };
        const rules = "Duality: the clues are both Skyscrapers and Numbered Rooms clues.";
        expect(guessOutsideKind(clues, both, rules)?.kinds).toEqual(["skyscraper", "numberedRooms"]);
        expect(guessOutsideKind(clues, both, "Skyscrapers.")?.kinds).toEqual(["skyscraper"]);
    });
});

describe("outsideRules: liars", () => {
    const solution = { a: 1, b: 2, c: 3 };
    const text = "Little Killer: sums along the diagonal. Liars: two clues point into one diagonal; one is a liar.";
    const clue = (value: number, line: string[]): OutsideClue => ({ value, line, side: "diagonal" });

    it("makes one rule per pair: exactly one clue is true", () => {
        // The diagonal sums to 6. One clue says 6 and the other (from the other end) says 9.
        const out = outsideRules([clue(6, ["a", "b", "c"]), clue(9, ["c", "b", "a"])], solution, 6, text);
        expect(out.rules).toHaveLength(1);
        expect(out.warnings.join()).toMatch(/liars/);
    });

    it("falls back to plain sums when both clues are false", () => {
        const out = outsideRules([clue(7, ["a", "b", "c"]), clue(9, ["c", "b", "a"])], solution, 6, text);
        expect(out.rules).toEqual([]);
    });
});
