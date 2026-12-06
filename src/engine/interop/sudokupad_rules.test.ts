import { describe, expect, it } from "vitest";

import { unreadRuleNames } from "@/engine/interop/sudokupad_rules.ts";

describe("unreadRuleNames", () => {
    const text =
        "Normal 6x6 Sudoku rules apply. Place the digits 1-6 exactly once in every row, column, and 2x3 box. " +
        "Thermometers: There are circles. Digits increase. Skyscrapers: Clues outside the grid count towers. " +
        "Numbered Rooms: A digit in the Nth position. Example: 3 4. Look-and-Say Cages: Cages say things.";

    it("lists the named rules that the importer does not build, and not the ones it does", () => {
        expect(unreadRuleNames(text)).toEqual(["Skyscrapers", "Numbered Rooms", "Look-and-Say Cages"]);
    });

    it("does not take a sentence or a note for a rule name", () => {
        expect(unreadRuleNames("Digits on a line must differ: they never repeat. Note: be kind.")).toEqual([]);
    });

    it("counts a rule as built only when the importer built it for this puzzle", () => {
        expect(unreadRuleNames("Parity Lines: alternate.", ["Parity line"])).toEqual([]);
        expect(unreadRuleNames("Parity Lines: alternate.")).toEqual(["Parity Lines"]);
    });
});
