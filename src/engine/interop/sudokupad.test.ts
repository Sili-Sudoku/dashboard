import { existsSync, readFileSync } from "node:fs";
import { compressToBase64 } from "lz-string";
import { describe, expect, it } from "vitest";

import { definitions } from "@/engine/definitions/index.ts";
import { extractSudokuPadId, importSudokuPad } from "@/engine/interop/sudokupad.ts";
import { compilePuzzle, solutionViolations } from "@/engine/runtime/compile.ts";
import { evaluate, lookupFromRecord } from "@/engine/runtime/evaluate.ts";
import { isNamedRule } from "@/engine/runtime/puzzle.ts";
import { parsePuzzle } from "@/engine/runtime/serialization.ts";

const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";

/** A hand-built SudokuPad puzzle: one 9x9 grid with every kind of clue that the importer reads. */
const sample = (): Record<string, unknown> => {
    const boxes = Array.from({ length: 9 }, (_, b) => ({
        cells: Array.from({ length: 9 }, (_, i) => [Math.floor(b / 3) * 3 + Math.floor(i / 3), (b % 3) * 3 + (i % 3)]),
        unique: true,
        hidden: true,
        type: "region",
    }));
    const dot = (center: number[], bg: string, text = "") => ({
        center,
        width: 0.34,
        height: 0.34,
        rounded: true,
        backgroundColor: bg,
        text,
    });
    return {
        id: "x",
        metadata: {
            title: "Test Puzzle",
            author: "Someone",
            rules: "Killer cages sum to their label.\nWhite dots are consecutive, black dots have a ratio of 2.",
            solution: SOLUTION,
        },
        cells: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => ({}))),
        cages: [
            ...boxes,
            {
                cells: [
                    [0, 0],
                    [0, 1],
                ],
                value: "11",
            },
            {
                cells: [
                    [1, 0],
                    [1, 1],
                ],
            },
        ],
        lines: [
            {
                wayPoints: [
                    [2.5, 0.5],
                    [2.5, 3.5],
                ],
                color: "#cccf",
                thickness: 19.2,
            }, // thermometer
            {
                wayPoints: [
                    [4.5, 0.5],
                    [4.5, 3.5],
                ],
                color: "#66f57cff",
                thickness: 12.8,
            }, // whisper
            {
                wayPoints: [
                    [5.5, 0.5],
                    [5.5, 3.5],
                ],
                color: "#ee4b2bff",
                thickness: 12.8,
            }, // parity
            {
                wayPoints: [
                    [6.5, 0.5],
                    [6.5, 3.5],
                ],
                color: "#f067f0ff",
                thickness: 12.8,
            }, // renban
            {
                wayPoints: [
                    [7.5, 0.5],
                    [7.5, 4.5],
                ],
                color: "#e4bfbbff",
                thickness: 12.8,
            }, // entropic
            {
                wayPoints: [
                    [8.5, 0.5],
                    [8.5, 8.5],
                ],
                color: "#2ecbffff",
                thickness: 12.8,
            }, // region sum
            {
                wayPoints: [
                    [0.5, 4.5],
                    [0.5, 8.5],
                ],
                color: "#dadaefff",
                thickness: 2.56,
            }, // between
            {
                wayPoints: [
                    [0.5, 0.5],
                    [8.5, 0.5],
                ],
                color: "#000000ff",
                thickness: "1px",
            }, // the grid drawing
        ],
        overlays: [
            dot([0.5, 4.5], "#dadaefff"),
            { ...dot([0.5, 8.5], "#dadaefff"), width: 0.55 },
            { center: [1.5, 5.5], width: 0.82, height: 0.82, backgroundColor: "#FFFFFF" }, // arrow circle
            { ...dot([3, 1.5], "#FFFFFF"), width: 0.34 }, // white dot between r3c2 and r4c2
            { ...dot([3.5, 2], "#000000"), width: 0.33 }, // black dot between r4c2 and r4c3
            { ...dot([3, 4.5], "#FFFFFF", "X"), width: 0.35 },
            { ...dot([3, 6.5], "#FFFFFF", "V"), width: 0.35 },
            { center: [4, 7], width: 0.62, height: 0.62, backgroundColor: "#FFFFFF", text: "" },
            { center: [4, 6.915], width: 0.1, height: 0.1, text: 7 },
            { center: [4, 7.085], width: 0.1, height: 0.1, text: 3 },
        ],
        underlays: [
            { center: [2.5, 0.5], width: 0.8, height: 0.8, rounded: true, backgroundColor: "#cccf" },
            { center: [5.5, 5.5], width: 0.894, height: 0.894, text: "⚽" },
            { center: [5.5, 5.5], width: 0.9, height: 0.9, backgroundColor: "#fff9" },
        ],
        arrows: [
            {
                wayPoints: [
                    [1.7, 5.7],
                    [1.5, 7.5],
                ],
                headLength: 0.35,
                color: "#aaaf",
                thickness: 3.2,
            },
        ],
    };
};

const ok = (input: unknown, options?: { sourceId?: string; demote?: boolean }) => {
    const result = importSudokuPad(input, options);
    if (result instanceof Error) throw result;
    return result;
};

/** A hand-made single 6x6 puzzle (2x3 boxes) with one green line on two cells. The grid is original. */
const single = (rules: string, extra: Record<string, unknown> = {}) => ({
    metadata: { title: "Single", rules, solution: "123456456123231564564231312645645312" },
    cells: Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => ({}))),
    regions: [0, 1, 2].flatMap((br) =>
        [0, 1].map((bc) => [0, 1].flatMap((r) => [0, 1, 2].map((c) => [br * 2 + r, bc * 3 + c]))),
    ),
    ...extra,
});

describe("importSudokuPad: a single grid", () => {
    const greenLine = [
        {
            wayPoints: [
                [0.5, 0.5],
                [1.5, 0.5],
            ],
            color: "#67f067ff",
            thickness: 9.6,
        },
    ];

    it("reads a 6x6 grid with its boxes, the digits 1-6 and the solution", () => {
        const { puzzle } = ok(single("Normal sudoku rules apply."));
        expect(puzzle.geometry).toEqual({ type: "grid", width: 6, height: 6, boxWidth: 3, boxHeight: 2 });
        expect(puzzle.domain.values).toEqual([1, 2, 3, 4, 5, 6]);
        expect(Object.keys(puzzle.solution ?? {})).toHaveLength(36);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
    });

    it("reads the abbreviated format: short names, bare keys, empty slots, and the title and solution as cages", () => {
        const boxes = single("").regions.map((region) => `[${region.map(([r, c]) => `[${r},${c}]`).join(",")}]`);
        const compact =
            `{id:'sxsm_test',ca:[{v:'title: Compact'},{v:'solution: 123456456123231564564231312645645312'}],` +
            `ce:[${Array.from({ length: 6 }, () => "[,,,,,]").join(",")}],re:[${boxes.join(",")}]}`;
        const { puzzle } = ok(`scl${compressToBase64(compact)}`);
        expect(puzzle.metadata.title).toBe("Compact");
        expect(puzzle.geometry).toEqual({ type: "grid", width: 6, height: 6, boxWidth: 3, boxHeight: 2 });
        expect(Object.keys(puzzle.solution ?? {})).toHaveLength(36);
    });

    it("reads a payload that is URL-encoded", () => {
        // lz-string's base64 can hold + / =; SudokuPad serves them as %2B %2F %3D.
        const data = {
            size: 4,
            title: "Tiny",
            grid: Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ({}))),
            solution: [..."1234341221434321"],
        };
        const payload = encodeURIComponent(compressToBase64(JSON.stringify(data)));
        expect(payload).toContain("%");
        expect(ok(`fpuz${payload}`).puzzle.solution?.r1c1).toBe(1);
    });

    it("takes the meaning of a coloured line and its difference from the rules text", () => {
        const rules = "Green lines are German Whispers. Adjacent digits differ by a difference of at least 2.";
        const { puzzle, warnings } = ok(single(rules, { lines: greenLine }));
        expect(warnings.join("\n")).not.toMatch(/no known meaning/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        const status = (values: Record<string, number>) =>
            evaluate(compiled, lookupFromRecord(values)).constraints.find((c) => c.id.startsWith("German whispers"))
                ?.status;
        expect(status({ r1c1: 1, r2c1: 3 })).not.toBe("violated"); // 2 apart: allowed by "at least 2"
        expect(status({ r1c1: 1, r2c1: 2 })).toBe("violated"); // 1 apart
    });

    it("reads a line of an unexplained colour as the rule that the stored solution fits, and says so", () => {
        // The line holds 1 and 4: it fits a parity line, a whisper (difference of at least 3) and a thermometer, and
        // not a renban line. The parity line comes first.
        const { warnings } = ok(single("Normal sudoku rules apply.", { lines: greenLine }));
        expect(warnings.join("\n")).toMatch(/read as "parity"/);
    });

    it("uses the difference that the rules state when it guesses Chinese whispers", () => {
        const rules = "Chinese Whispers: adjacent digits on a line have a difference of at most 3.";
        const { puzzle, warnings } = ok(single(rules, { lines: greenLine }));
        expect(warnings.join("\n")).toMatch(/read as "closeWhisper"/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
    });

    it("follows a line that is drawn as a smooth curve, with waypoints inside the cells", () => {
        const curve = [
            {
                ...greenLine[0],
                wayPoints: [
                    [0.5, 0.167],
                    [0.5, 1.5],
                    [0.833, 1.833],
                    [0.5, 2.5],
                ],
            },
        ];
        const { warnings } = ok(single("Normal sudoku rules apply.", { lines: curve }));
        expect(warnings.join("\n")).not.toMatch(/bent segment/);
        expect(warnings.join("\n")).toMatch(/read as/); // the three cells 1 2 3 fit a rule
    });

    it("leaves a line out when no rule fits the stored solution", () => {
        // 1, 4, 2 down the first column fits none of the rules the importer can build.
        const line = [
            {
                ...greenLine[0],
                wayPoints: [
                    [0.5, 0.5],
                    [1.5, 0.5],
                    [2.5, 0.5],
                ],
            },
        ];
        const { warnings } = ok(single("Normal sudoku rules apply.", { lines: line }));
        expect(warnings.join("\n")).toMatch(/no known meaning/);
    });

    it("reads a cage number as a sum and a look-and-say when the stored solution fits both", () => {
        // Row 1 is 1 2 3 4 5 6: the cells holding 2, 4 and 6 sum to 12, and hold exactly one 2.
        const cages = [
            {
                cells: [
                    [0, 1],
                    [0, 3],
                    [0, 5],
                ],
                value: "12",
            },
        ];
        const { puzzle, warnings } = ok(single("Look-and-Say cages: say the clue aloud.", { cages }));
        expect(warnings.join("\n")).toMatch(/read with the rules: sum, say, distinct/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
    });

    it("reads cages with no number as having different totals when the rules say so and the solution agrees", () => {
        // Row 1 is 1 2 3 4 5 6: the cages hold 1+2 = 3 and 3+4 = 7.
        const cages = [
            {
                cells: [
                    [0, 0],
                    [0, 1],
                ],
            },
            {
                cells: [
                    [0, 2],
                    [0, 3],
                ],
            },
        ];
        const rules = "Killer cages: digits do not repeat in a cage. Each cage has a different total sum.";
        const { puzzle, warnings } = ok(single(rules, { cages }));
        expect(warnings.join("\n")).toMatch(/different totals/);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Different cage totals")).toHaveLength(1);
        // Equal totals in the stored solution (1+2 and the single 3) contradict the rule, so it is not added.
        const equal = [cages[0], { cells: [[0, 2]] }];
        const again = ok(single(rules, { cages: equal }));
        expect(again.warnings.join("\n")).not.toMatch(/different totals/);
    });

    it("reads letters on cells as clones when the stored solution fits", () => {
        // r1c1 and r2c4 both hold 1 in the stored solution.
        const underlays = [
            { center: [0.5, 0.5], width: 0.8, height: 0.8, text: "A" },
            { center: [1.5, 3.5], width: 0.8, height: 0.8, text: "A" },
        ];
        const { puzzle, warnings } = ok(
            single("Clones: cells with the same letter hold the same digit.", { underlays }),
        );
        expect(warnings.join("\n")).toMatch(/read as "clone"/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Clone")).toHaveLength(1);
    });

    it("reads a number beside an outside arrow as a sum along that diagonal", () => {
        // From the cell above column 1, down and right: 2 + 6 + 5 + 3 + 5 = 21 in the stored solution.
        const overlays = [{ center: [-0.5, 0.5], width: 1, height: 1, text: "21", fontSize: 32, color: "#000000" }];
        const arrows = [
            {
                wayPoints: [
                    [-0.266, 0.734],
                    [-0.068, 0.932],
                ],
                color: "#000000",
                thickness: 3,
            },
        ];
        const { puzzle, warnings } = ok(single("Little Killer: sums along the diagonal.", { overlays, arrows }));
        expect(warnings.join("\n")).toMatch(/read as "sum"/);
        expect(warnings.join("\n")).not.toMatch(/has no circle/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "sum")).toHaveLength(1);
    });

    it("reads an outside arrow with no number as a sum that is a multiple", () => {
        // 2 + 6 + 5 + 3 + 5 = 21 along the diagonal from above column 1: a multiple of 7.
        const arrows = [
            {
                wayPoints: [
                    [-0.266, 0.734],
                    [-0.068, 0.932],
                ],
                color: "#000000",
                thickness: 3,
            },
        ];
        const { puzzle, warnings } = ok(
            single("Arrows outside the grid say that the sum of the digits on the diagonal is a multiple of 7.", {
                arrows,
            }),
        );
        expect(warnings.join("\n")).toMatch(/multiple of 7/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Multiple")).toHaveLength(1);
        // A multiple of 4 does not fit 21, so no rule is made.
        const wrong = ok(single("The sum along the arrows' diagonals is a multiple of 4.", { arrows }));
        expect(wrong.puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Multiple")).toBe(false);
    });

    it("reads plain circles as counting circles when the stored solution fits", () => {
        // Circles on r1c1 (1), r1c2 (2) and r2c5 (2): one circle holds a 1, and two circles hold a 2.
        const circle = (center: number[]) => ({
            center,
            width: 0.82,
            height: 0.82,
            rounded: true,
            backgroundColor: "#FFFFFF",
            borderColor: "#000000",
        });
        const underlays = [circle([0.5, 0.5]), circle([0.5, 1.5]), circle([1.5, 4.5])];
        const { puzzle, warnings } = ok(
            single("Counting Circles: say how many circles hold the digit.", { underlays }),
        );
        expect(warnings.join("\n")).toMatch(/counting circles/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Counting circles")).toHaveLength(6);
    });

    it("reads a grey circle as odd when the rules say so and the stored solution fits", () => {
        // r1c1 holds 1: odd. The same circle drawn like a thermometer bulb is a grey circle all the same.
        const underlays = [{ center: [0.5, 0.5], width: 0.8, height: 0.8, rounded: true, backgroundColor: "#0003" }];
        const { puzzle, warnings } = ok(single("Digits in grey circles are odd.", { underlays }));
        expect(warnings.join("\n")).toMatch(/read as "odd"/);
        expect(puzzle.constraints).toContainEqual({ use: "odd", cell: "r1c1" });
        // A grey circle on a 2 does not fit "odd", so it gets no rule.
        const even = [{ center: [0.5, 1.5], width: 0.8, height: 0.8, rounded: true, backgroundColor: "#0003" }];
        expect(
            ok(single("Digits in grey circles are odd.", { underlays: even })).puzzle.constraints,
        ).not.toContainEqual({ use: "odd", cell: "r1c2" });
    });

    it("reads arrows as parity lines too when the rules call them both", () => {
        // The circle on r2c3 holds 6 and the shaft r2c4..r2c6 holds 1 2 3: it sums to 6 and alternates in parity.
        const overlays = [{ center: [1.5, 2.5], width: 0.82, height: 0.82, backgroundColor: "#FFFFFF" }];
        const arrows = [
            {
                wayPoints: [
                    [1.5, 2.5],
                    [1.5, 5.5],
                ],
                color: "#aaaf",
                thickness: 3.2,
            },
        ];
        const text = "Duality: all clues are both Arrows and Parity Lines. The arrows are parity lines.";
        const { puzzle, warnings } = ok(single(text, { overlays, arrows }));
        expect(warnings.join("\n")).toMatch(/also read as parity lines/);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Parity line")).toHaveLength(3);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
    });

    it("leaves coordinate cages out when the stored solution does not fit them", () => {
        const cages = [
            {
                cells: [
                    [0, 0],
                    [0, 1],
                ],
            },
        ];
        const rules =
            "Digits inside a cage must match its row, column, box or position in the box. All cages are given.";
        const { puzzle, warnings } = ok(single(rules, { cages }));
        // Cells outside the cage match a coordinate in this board, so "all cages are given" cannot hold.
        expect(warnings.join("\n")).toMatch(/no rule that the importer knows fits them/);
        expect(puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Coordinates")).toBe(false);
    });

    it("reads small arrows in cells as search or hits, when the text names it and the solution fits", () => {
        const arrow = (from: number[], to: number[]) => ({ wayPoints: [from, to], headLength: 0.13, color: "#000000" });
        // r1c3 holds 3 and points right: three steps on is r1c6, which holds 6.
        const search = ok(
            single("Search 6: the digit in a cell with an arrow is the number of steps to the 6.", {
                arrows: [arrow([0.5, 2.375], [0.5, 2.625])],
            }),
        );
        expect(search.warnings.join("\n")).toMatch(/search 6/);
        expect(search.puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Search")).toHaveLength(6);
        // r1c1 holds 1 and points down: of r2c1..r6c1 (4 2 5 3 6) only the 2 is two steps away from it. One hit.
        const hits = ok(
            single("Hits: a cell N steps along an arrow that holds N is hit. The digit counts the hits.", {
                arrows: [arrow([0.375, 0.5], [0.625, 0.5])],
            }),
        );
        expect(hits.warnings.join("\n")).toMatch(/"hits"/);
        for (const { puzzle } of [search, hits]) {
            const compiled = compilePuzzle(puzzle, definitions);
            if (compiled instanceof Error) throw compiled;
            expect([...solutionViolations(compiled)]).toEqual([]);
        }
        // An arrow whose digit does not point at the 6 is left out.
        const wrong = ok(
            single("Search 6: the digit in a cell with an arrow is the number of steps to the 6.", {
                arrows: [arrow([0.375, 0.5], [0.625, 0.5])],
            }),
        );
        expect(wrong.puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Search")).toBe(false);
    });

    it("reads a small arrow that spans 0.6 of a cell as a cell arrow, not as an arrow without a circle", () => {
        // SudokuMaker draws 0.2 to 0.8. In floating point that reach is a little over 0.6.
        const arrows = [
            {
                wayPoints: [
                    [0.5, 0.2],
                    [0.5, 0.8],
                ],
                headLength: 0.25,
                color: "#d3d3d3ff",
            },
        ];
        const { warnings } = ok(single("No rule for these arrows.", { arrows }));
        expect(warnings.join("\n")).toMatch(/1 small arrow\(s\) in cells were left out/);
        expect(warnings.join("\n")).not.toMatch(/has no circle/);
    });

    it("reads unlabelled cages of one shape as clones", () => {
        // r1c1 r1c2 hold 1 2 and r1c4 r1c5 hold 4 5: not clones. r1c1 r1c2 and r2c4 r2c5 hold 1 2 and 1 2: clones.
        const cage = (cells: number[][]) => ({ cells });
        const rules = "Clones: cages contain exactly the same digits in the same relative positions.";
        const clones = ok(
            single(rules, {
                cages: [
                    cage([
                        [0, 0],
                        [0, 1],
                    ]),
                    cage([
                        [1, 3],
                        [1, 4],
                    ]),
                ],
            }),
        );
        expect(clones.puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Clone")).toHaveLength(2);
        const notClones = ok(
            single(rules, {
                cages: [
                    cage([
                        [0, 0],
                        [0, 1],
                    ]),
                    cage([
                        [0, 3],
                        [0, 4],
                    ]),
                ],
            }),
        );
        expect(notClones.puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Clone")).toBe(false);
    });

    it("reads a square on a corner as an intersection clue when at least two diagonal sums equal it", () => {
        // From the corner between r3|r4 and c2|c3 the up-left and up-right diagonals both sum to 7 (3+4 and 1+1+5).
        const square = (at: number[], text?: number) =>
            text === undefined
                ? { center: at, width: 0.52, height: 0.52, backgroundColor: "#FFFFFF" }
                : { center: at, width: 0, height: 0.5, text };
        const rules = "Intersections: at least two of the four diagonal sums from a clue equal the number in it.";
        const good = ok(single(rules, { overlays: [square([3, 2]), square([3, 2], 7)] }));
        expect(good.puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Intersection")).toHaveLength(1);
        const compiled = compilePuzzle(good.puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        const bad = ok(single(rules, { overlays: [square([3, 2]), square([3, 2], 8)] }));
        expect(bad.puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Intersection")).toBe(false);
    });

    it("reads line colours written as oklch()", () => {
        // 88.7% lightness and hue 209 is a pale blue: the line has a colour, so it is not "without points or colour".
        const lines = [
            {
                wayPoints: [
                    [0.5, 0.5],
                    [0.5, 1.5],
                ],
                color: "oklch(88.739% 0.07926 208.88)",
                thickness: 9.6,
            },
        ];
        const { warnings } = ok(single("Normal sudoku rules apply.", { lines }));
        expect(warnings.join("\n")).not.toMatch(/without points or colour/);
        expect(warnings.join("\n")).toMatch(/colour #[0-9a-f]{6}/);
    });

    it("reads a small circle as primesweeper when the text names primes and the solution fits", () => {
        // r1c3 holds 3: its block (2 3 4 / 5 6 1) has three primes (2, 3 and 5).
        const circle = (center: number[]) => ({
            center,
            width: 0.62,
            height: 0.62,
            rounded: true,
            backgroundColor: "#c1c27390",
        });
        const text = "Primesweeper: a circled digit counts the primes in the 3x3 block around it, itself included.";
        const { puzzle } = ok(single(text, { underlays: [circle([0.5, 2.5])] }));
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Primesweeper")).toHaveLength(1);
        // On r1c1 (holding 1) the block has two primes: it does not fit.
        const wrong = ok(single(text, { underlays: [circle([0.5, 0.5])] }));
        expect(wrong.puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Primesweeper")).toBe(false);
    });

    it("reads zones: the digits in the label appear in the cage", () => {
        // r1c1, r1c2 and r2c1 hold 1, 2 and 4 in the stored solution.
        const cage = (value: string) => [
            {
                cells: [
                    [0, 0],
                    [0, 1],
                    [1, 0],
                ],
                value,
            },
        ];
        const rules = "Zones: each digit listed in the top-left corner of a cage appears in the cage.";
        const { puzzle, warnings } = ok(single(rules, { cages: cage("14") }));
        expect(warnings.join("\n")).toMatch(/rules: zone/);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Zone")).toHaveLength(2);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        // No 3 in the cage: the label does not fit, so no zone rule is made.
        expect(
            ok(single(rules, { cages: cage("13") })).puzzle.constraints.some(
                (k) => isNamedRule(k) && k.name === "Zone",
            ),
        ).toBe(false);
    });

    it("reads hot friendly cells: a cell holding its row, column or box number counts one more", () => {
        // r1c1, r1c2 and r2c1 hold 1, 2 and 4: the first two are friendly (row 1, column 2), so the values are 2, 3, 4.
        const cage = (value: string) => [
            {
                cells: [
                    [0, 0],
                    [0, 1],
                    [1, 0],
                ],
                value,
            },
        ];
        const rules = "Hot friendly cells have a value 1 more than their digit. Cages sum their values.";
        const { puzzle, warnings } = ok(single(rules, { cages: cage("9") }));
        expect(warnings.join("\n")).toMatch(/hot friendly cells/);
        expect(puzzle.constraints.filter((k) => isNamedRule(k) && k.name === "Hot cage sum")).toHaveLength(1);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        // A sum of plain digits does not fit the stored solution: it is read as an ordinary killer sum.
        const plain = ok(single(rules, { cages: cage("7") }));
        expect(plain.puzzle.constraints.some((k) => isNamedRule(k) && k.name === "Hot cage sum")).toBe(false);
    });

    it("does not read look-and-say cage labels as killer sums", () => {
        const rules = "Look-and-Say cages: the number in the cage is split into pairs, one for each digit.";
        const cages = [
            {
                cells: [
                    [0, 0],
                    [0, 1],
                ],
                value: "1122",
            },
        ];
        const { puzzle, warnings } = ok(single(rules, { cages }));
        expect(JSON.stringify(puzzle.constraints)).not.toMatch(/killer/);
        expect(warnings.join("\n")).toMatch(/cage\(s\) were drawn without a rule/);
    });

    it("does not read the dots of sum-dot rules as Kropki dots", () => {
        const rules =
            "Ciphered Sum Dots: digits touching a sum dot add up to its value. Different letters, different values.";
        const overlays = [{ center: [1, 0.5], width: 0.34, height: 0.34, backgroundColor: "#ffffff" }];
        const { puzzle } = ok(single(rules, { overlays }));
        expect(JSON.stringify(puzzle.constraints)).not.toMatch(/kropki/);
    });
});

describe("extractSudokuPadId", () => {
    it("reads a link or a bare id, and nothing else", () => {
        expect(extractSudokuPadId("https://sudokupad.app/yq7ne5npni?setting-nogrid=1")).toBe("yq7ne5npni");
        expect(extractSudokuPadId("sudokupad.app/abc_DEF-1")).toBe("abc_DEF-1");
        expect(extractSudokuPadId(" yq7ne5npni ")).toBe("yq7ne5npni");
        expect(extractSudokuPadId("https://sudokupad.app/adventure/1356-jk")).toBe("adventure/1356-jk");
        expect(extractSudokuPadId("sudokupad.app/adventure/1356-jk?setting-nogrid=1")).toBe("adventure/1356-jk");
        expect(extractSudokuPadId("adventure/1356-jk")).toBe("adventure/1356-jk");
        expect(extractSudokuPadId("https://sudokupad.app/a/b/c/d")).toBeUndefined();
        expect(extractSudokuPadId("sclN4Igl")).toBeUndefined();
        expect(extractSudokuPadId("sclN4Igl/ab")).toBeUndefined();
        expect(extractSudokuPadId("https://example.com/yq7ne5npni")).toBeUndefined();
        expect(extractSudokuPadId('{"a":1}')).toBeUndefined();
    });
});

describe("importSudokuPad", () => {
    it("reads compressed scl text, a link that holds the data, and the decoded JSON equally", () => {
        const data = sample();
        const scl = `scl${compressToBase64(JSON.stringify(data))}`;
        const a = ok(scl).puzzle;
        expect(ok(`https://sudokupad.app/${scl}`).puzzle).toEqual(a);
        expect(ok(JSON.stringify(data)).puzzle).toEqual(a);
        expect(ok(data).puzzle).toEqual(a);
    });

    it("keeps the line breaks of the rules text, and keeps the author on one line", () => {
        const data = sample();
        const meta = data.metadata as Record<string, unknown>;
        meta.rules = "  First rule.  \r\n\r\n\r\n\r\n  Second rule.\n \nThird rule.  ";
        meta.author = "Some\none";
        const { puzzle } = ok(data, { demote: false });
        expect(puzzle.metadata.description).toBe("First rule.\n\nSecond rule.\n\nThird rule.");
        expect(puzzle.metadata.author).toBe("Some one");
    });

    it("converts every clue kind", () => {
        // The sample's stored solution is not a real one: it breaks its own rules, which are kept so the test can read them.
        const { puzzle, warnings } = ok(sample(), { demote: false, sourceId: "abcd1234" });
        // The only complaint is that the sample has one football cell instead of nine.
        expect(warnings).toEqual(['the "football" region has 1 cells, not 9']);
        expect(puzzle.metadata).toMatchObject({
            id: "test-puzzle",
            title: "Test Puzzle",
            author: "Someone",
            source: "https://sudokupad.app/abcd1234",
            description: "Killer cages sum to their label.\nWhite dots are consecutive, black dots have a ratio of 2.",
        });
        expect(puzzle.geometry).toEqual({
            type: "composite",
            grids: [{ id: "g1", row: 0, col: 0, width: 9, height: 9 }],
        });
        expect(puzzle.regions).toEqual({ football: ["r6c6"] });
        expect(Object.keys(puzzle.solution ?? {})).toHaveLength(81);
        expect(puzzle.solution?.r1c1).toBe(5);

        const c = puzzle.constraints;
        expect(c).toContainEqual({ use: "sudoku", extraRegions: ["football"] });
        expect(c).toContainEqual({ use: "killer", cells: ["r1c1", "r1c2"], sum: 11 });
        expect(c).toContainEqual({ use: "killer", cells: ["r2c1", "r2c2"] });
        expect(c).toContainEqual({ use: "kropkiDifference", cells: ["r3c2", "r4c2"] });
        expect(c).toContainEqual({ use: "kropkiRatio", cells: ["r4c2", "r4c3"] });
        expect(c).toContainEqual({ use: "xv", cells: ["r3c5", "r4c5"], target: 10 });
        expect(c).toContainEqual({ use: "xv", cells: ["r3c7", "r4c7"], target: 5 });
        expect(c).toContainEqual({ use: "quadruple", cells: ["r4c7", "r4c8", "r5c7", "r5c8"], values: [3, 7] });
        const names = (c as readonly { name?: string }[]).filter((x) => x.name).map((x) => x.name);
        const count = (n: string) => names.filter((x) => x === n).length;
        expect(count("Thermometer")).toBe(1);
        expect(count("Arrow")).toBe(1);
        expect(count("German whispers")).toBe(3);
        expect(count("Parity line")).toBe(3);
        expect(count("Renban line")).toBe(1 + 6); // allDifferent + the 4-cell pairs
        expect(count("Entropic line")).toBe(3);
        expect(count("Region sum line")).toBe(2); // 9 cells in 3 boxes -> 3 segments
        expect(count("Between line")).toBe(1);
        expect(c).toContainEqual({
            rule: ["==", ["sum", ["cells", ["r2c7", "r2c8"]]], ["value", "r2c6"]],
            name: "Arrow",
        });
    });

    it("builds a puzzle that the app parses and compiles", () => {
        const { puzzle } = ok(sample());
        const parsed = parsePuzzle(JSON.parse(JSON.stringify(puzzle)));
        expect(parsed).not.toBeInstanceOf(Error);
        const compiled = compilePuzzle(parsed as Exclude<typeof parsed, Error>, definitions, {
            validateSolution: false,
        });
        expect(compiled).not.toBeInstanceOf(Error);
    });

    it("reports what it cannot read and keeps going", () => {
        const data = sample();
        (data.lines as unknown[]).push(
            {
                wayPoints: [
                    [1.5, 0.5],
                    [1.5, 2.5],
                ],
                color: "#123456ff",
                thickness: 12.8,
            },
            {
                wayPoints: [
                    [1.5, 0.5],
                    [3.5, 1.5],
                ],
                color: "#66f57cff",
                thickness: 12.8,
            },
        );
        (data.overlays as unknown[]).push({ center: [1.5, 1.5], width: 0.77, height: 0.77, text: "?" });
        (data.underlays as unknown[]).push({ center: [7.5, 7.5], width: 0.5, height: 0.5, text: "\u{1f984}" });
        (data.cells as Record<string, unknown>[][])[0][0] = { value: 5, candidates: [1] };
        const { puzzle, warnings } = ok(data);
        expect(warnings.join("\n")).toMatch(/colour #123456/);
        expect(warnings.join("\n")).toMatch(/bent segment/);
        expect(warnings.join("\n")).toMatch(/unknown kind at 1.5,1.5/);
        expect(warnings.join("\n")).toMatch(/symbol/);
        expect(warnings.join("\n")).toMatch(/cell r1c1 has data/);
        expect(puzzle.givens).toEqual({ r1c1: 5 });
    });

    it("refuses a puzzle whose solution has the wrong size", () => {
        const data = sample();
        (data.metadata as Record<string, unknown>).solution = "123";
        const result = importSudokuPad(data);
        expect(result).toBeInstanceOf(Error);
        expect((result as Error).message).toMatch(/no stored solution/);
    });

    it("leaves out a cage outside the grids, with a warning", () => {
        const data = sample();
        (data.cages as unknown[]).push({
            cells: [
                [0, 8],
                [0, 9],
            ],
            value: "3",
        });
        const { warnings } = ok(data);
        expect(warnings.join("\n")).toMatch(/outside the grids/);
    });

    it("rejects input that is not a usable puzzle", () => {
        expect(importSudokuPad(42)).toBeInstanceOf(Error);
        expect(importSudokuPad("hello")).toBeInstanceOf(Error);
        expect(importSudokuPad("{not json")).toBeInstanceOf(Error);
        expect(importSudokuPad("[1]")).toBeInstanceOf(Error);
        expect(importSudokuPad("sclnot-valid-lz")).toBeInstanceOf(Error);
        expect(importSudokuPad(`scl${"A".repeat(200_000)}`)).toBeInstanceOf(Error);
        expect(importSudokuPad({ cages: [], cells: [] })).toBeInstanceOf(Error);
        expect(importSudokuPad({ cages: [{ type: "region", cells: [[0, 0]] }] })).toBeInstanceOf(Error);
        expect(
            importSudokuPad({
                cages: [
                    {
                        type: "region",
                        cells: [
                            [0, 0],
                            [0, 1],
                            [0, 2],
                            [1, 0],
                            [1, 1],
                            [1, 2],
                            [2, 0],
                            [2, 1],
                            [2, 5],
                        ],
                    },
                ],
            }),
        ).toBeInstanceOf(Error);
    });
});

// The real puzzle belongs to its setters, so it lives in the gitignored private folder. Without it this test skips.
const FIXTURE = "src/engine/puzzles/private/sudokupad_yq7ne5npni.scl";
describe.skipIf(!existsSync(FIXTURE))("a real SudokuPad puzzle (private fixture)", () => {
    it("imports without warnings and its own solution satisfies every constraint", () => {
        const { puzzle, warnings } = ok(readFileSync(FIXTURE, "utf8"), { sourceId: "yq7ne5npni" });
        expect(warnings).toEqual([]);
        const parsed = parsePuzzle(JSON.parse(JSON.stringify(puzzle)));
        expect(parsed).not.toBeInstanceOf(Error);
        // compilePuzzle rejects a puzzle whose declared solution breaks a constraint.
        expect(compilePuzzle(parsed as Exclude<typeof parsed, Error>, definitions)).not.toBeInstanceOf(Error);
    });
});

describe("importSudokuPad: clues written outside the grid", () => {
    const clue = (center: number[], text: string) => ({ center, width: 1, height: 1, text });

    it("reads numbers beside the rows and columns as the rule that the stored solution fits", () => {
        // Column 1 is 1 4 2 5 3 6, so a skyscraper looking down sees 4. Column 2 is 2 5 3 6 1 4: it sees 3.
        const overlays = [clue([-0.5, 0.5], "4"), clue([-0.5, 1.5], "3")];
        const { puzzle, warnings } = ok(single("Skyscrapers: clues count the towers that can be seen.", { overlays }));
        expect(warnings.join("\n")).toMatch(/read as "skyscraper"/);
        expect(warnings.join("\n")).not.toMatch(/overlay of an unknown kind/);
        const compiled = compilePuzzle(puzzle, definitions);
        if (compiled instanceof Error) throw compiled;
        expect([...solutionViolations(compiled)]).toEqual([]);
        // A clue of 5 on column 1 would break the rule.
        const wrong = ok(single("Skyscrapers: x.", { overlays: [clue([-0.5, 0.5], "5")] }));
        expect(wrong.warnings.join("\n")).not.toMatch(/read as "skyscraper"/);
    });
});

describe("importSudokuPad: a ring of outside cells", () => {
    // An original 4x4 sudoku on a 6x6 canvas. The cells around it hold the skyscraper clues (top and left) that the
    // solver places.
    const SOLUTION = ".3221." + "41234." + "23412." + "22143." + "14321." + "......";
    const ring = (rules: string, solution = SOLUTION) => ({
        metadata: { title: "Ring", rules, solution },
        cells: Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => ({}))),
        regions: [1, 3].flatMap((r) => [1, 3].map((c) => [r, r + 1].flatMap((a) => [c, c + 1].map((b) => [a, b])))),
    });
    const compiled = (puzzle: Parameters<typeof compilePuzzle>[0]) => {
        const c = compilePuzzle(puzzle, definitions);
        if (c instanceof Error) throw c;
        return c;
    };

    it("puts the sudoku inside the ring and keeps a cell for each clue", () => {
        const { puzzle } = ok(ring("Skyscrapers: Outside cells count the towers that can be seen."));
        expect(puzzle.geometry.type).toBe("composite");
        expect(Object.keys(puzzle.solution ?? {})).toHaveLength(16 + 8);
    });

    it("reads the outside cells as the rule that the stored solution fits", () => {
        const { puzzle, warnings } = ok(ring("Skyscrapers: Outside cells count the towers that can be seen."));
        expect(warnings.join("\n")).toMatch(/read as "skyscraper"/);
        expect([...solutionViolations(compiled(puzzle))]).toEqual([]);
        // The rule has force: a clue of 2 where 3 towers are seen breaks it.
        const wrong = { ...puzzle, solution: { ...puzzle.solution, r1c2: 2 } };
        expect(() => compiled(wrong)).toThrow(/violates/);
    });
});
