import { describe, expect, it } from "vitest";
import { demoteBrokenRules } from "@/engine/interop/sudokupad_demote.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

// A 4x4 grid whose solution has 1 2 in the top row, so a cage over those two cells sums to 3.
const puzzle = (constraints: PuzzleDefinition["constraints"]): PuzzleDefinition => ({
    version: 1,
    metadata: { id: "t", title: "t" },
    geometry: { type: "grid", width: 4, height: 4, boxWidth: 2, boxHeight: 2 },
    domain: { values: [1, 2, 3, 4] },
    constraints,
    solution: {
        r1c1: 1,
        r1c2: 2,
        r1c3: 3,
        r1c4: 4,
        r2c1: 3,
        r2c2: 4,
        r2c3: 1,
        r2c4: 2,
        r3c1: 2,
        r3c2: 1,
        r3c3: 4,
        r3c4: 3,
        r4c1: 4,
        r4c2: 3,
        r4c3: 2,
        r4c4: 1,
    },
});

describe("demoteBrokenRules", () => {
    it("keeps a rule that the stored solution obeys", () => {
        const input = puzzle([{ use: "killer", cells: ["r1c1", "r1c2"], sum: 3 }]);
        const out = demoteBrokenRules(input);
        expect(out.puzzle).toBe(input);
        expect(out.warnings).toEqual([]);
    });

    it("draws a rule that the stored solution breaks, with its number, and stops enforcing it", () => {
        const out = demoteBrokenRules(
            puzzle([
                { use: "killer", cells: ["r1c1", "r1c2"], sum: 3 },
                { use: "killer", cells: ["r1c3", "r1c4"], sum: 9 },
            ]),
        );
        expect(out.puzzle.constraints).toHaveLength(1);
        expect(out.puzzle.objects?.some((o) => o.kind === "cage")).toBe(true);
        expect(out.warnings.join()).toMatch(/1 killer could not be enforced/);
    });

    it("drops a rule that names a cell that is not there", () => {
        const out = demoteBrokenRules(puzzle([{ use: "killer", cells: ["r1c1", "r9c9"], sum: 3 }]));
        expect(out.puzzle.constraints).toEqual([]);
    });
});
