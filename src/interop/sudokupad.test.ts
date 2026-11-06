import { existsSync, readFileSync } from "node:fs";
import { compressToBase64 } from "lz-string";
import { describe, expect, it } from "vitest";

import { definitions } from "@/definitions/index.ts";
import { extractSudokuPadId, importSudokuPad } from "@/interop/sudokupad.ts";
import { compilePuzzle } from "@/runtime/compile.ts";
import { parsePuzzle } from "@/runtime/serialization.ts";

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
        metadata: { title: "Test Puzzle", author: "Someone", rules: "Line one.\nLine two.", solution: SOLUTION },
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

const ok = (input: unknown, options?: { sourceId?: string }) => {
    const result = importSudokuPad(input, options);
    if (result instanceof Error) throw result;
    return result;
};

describe("extractSudokuPadId", () => {
    it("reads a link or a bare id, and nothing else", () => {
        expect(extractSudokuPadId("https://sudokupad.app/yq7ne5npni?setting-nogrid=1")).toBe("yq7ne5npni");
        expect(extractSudokuPadId("sudokupad.app/abc_DEF-1")).toBe("abc_DEF-1");
        expect(extractSudokuPadId(" yq7ne5npni ")).toBe("yq7ne5npni");
        expect(extractSudokuPadId("sclN4Igl")).toBeUndefined();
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

    it("converts every clue kind", () => {
        const { puzzle, warnings } = ok(sample(), { sourceId: "abcd1234" });
        // The only complaint is that the sample has one football cell instead of nine.
        expect(warnings).toEqual(['the "football" region has 1 cells, not 9']);
        expect(puzzle.metadata).toMatchObject({
            id: "test-puzzle",
            title: "Test Puzzle",
            author: "Someone",
            source: "https://sudokupad.app/abcd1234",
            description: "Line one. Line two.",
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

    it("drops a solution of the wrong size, and a cage outside the grids", () => {
        const data = sample();
        (data.metadata as Record<string, unknown>).solution = "123";
        (data.cages as unknown[]).push({
            cells: [
                [0, 8],
                [0, 9],
            ],
            value: "3",
        });
        const { puzzle, warnings } = ok(data);
        expect(puzzle.solution).toBeUndefined();
        expect(warnings.join("\n")).toMatch(/solution string does not match/);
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
const FIXTURE = "src/puzzles/private/sudokupad_yq7ne5npni.scl";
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
