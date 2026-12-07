/** The constraints of a puzzle, sorted into the clue lists of the f-puzzles format. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { isDefinitionRef, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import {
    type FPuzzlesCellsClue,
    type FPuzzlesLinesClue,
    type FPuzzlesArrowClue,
    type FPuzzlesCloneClue,
    type FPuzzlesQuadrupleClue,
    type FPuzzlesCellClue,
    type FPuzzlesOutsideClue,
    type FPuzzlesLittleKillerClue,
    toFPuzzlesCell,
    sandwichAnchor,
    littleKillerAnchor,
} from "@/engine/interop/fpuzzles_format.ts";

export interface Clues {
    cage: FPuzzlesCellsClue[];
    thermometer: FPuzzlesLinesClue[];
    arrow: FPuzzlesArrowClue[];
    difference: FPuzzlesCellsClue[];
    ratio: FPuzzlesCellsClue[];
    odd: FPuzzlesCellClue[];
    even: FPuzzlesCellClue[];
    minimumClues: FPuzzlesCellClue[];
    maximumClues: FPuzzlesCellClue[];
    palindromeLines: FPuzzlesLinesClue[];
    cloneClues: FPuzzlesCloneClue[];
    quadrupleClues: FPuzzlesQuadrupleClue[];
    xvClues: FPuzzlesCellsClue[];
    littlekillersumClues: FPuzzlesLittleKillerClue[];
    sandwichsumClues: FPuzzlesOutsideClue[];
    betweenlineLines: FPuzzlesLinesClue[];
    antiknightFlag: boolean;
    antikingFlag: boolean;
    nonconsecutiveFlag: boolean;
    disjointgroupsFlag: boolean;
    negativeKinds: Set<"difference" | "ratio" | "xv">;
}

type Params = Record<string, unknown>;

const exportCells = (cells: readonly CellId[]): string[] | undefined => {
    const out: string[] = [];
    for (const c of cells) {
        const f = toFPuzzlesCell(c);
        if (!f) return undefined;
        out.push(f);
    }
    return out;
};

/** The cell of a one-cell marker: a `cell` parameter, or the first of `cells`. */
const markerCell = (params: Params): string | undefined => {
    const raw =
        typeof params.cell === "string"
            ? params.cell
            : Array.isArray(params.cells)
              ? (params.cells as unknown[])[0]
              : undefined;
    return typeof raw === "string" ? toFPuzzlesCell(raw) : undefined;
};

/** The kinds that are made of cells or lines. Return false when `use` is not one of them. */
const addShapeClue = (k: Clues, use: string, params: Params, warnings: string[]): boolean => {
    if (use === "killer") {
        if (params.distinct === false) {
            const anchor = littleKillerAnchor(params.cells as CellId[]);
            if (!anchor || typeof params.sum !== "number") {
                warnings.push(
                    "the exporter skipped a littlekillersum with cells that are not a straight diagonal, or with no sum",
                );
                return true;
            }
            k.littlekillersumClues.push({ cell: anchor.cell, direction: anchor.direction, value: String(params.sum) });
            return true;
        }
        const cells = exportCells(params.cells as CellId[]);
        if (!cells) {
            warnings.push("the exporter skipped a killer cage with a non-grid cell id");
            return true;
        }
        k.cage.push({ cells, ...(typeof params.sum === "number" ? { value: String(params.sum) } : {}) });
    } else if (use === "thermometer" || use === "palindrome" || use === "betweenline") {
        const cells = exportCells(params.cells as CellId[]);
        if (!cells) {
            warnings.push(
                `the exporter skipped a ${use === "thermometer" ? "thermometer" : use} with a non-grid cell id`,
            );
            return true;
        }
        const list =
            use === "thermometer" ? k.thermometer : use === "palindrome" ? k.palindromeLines : k.betweenlineLines;
        list.push({ lines: [cells] });
    } else if (use === "arrow") {
        const bulbRaw = params.bulb;
        const bulbCells = Array.isArray(bulbRaw) ? (bulbRaw as CellId[]) : typeof bulbRaw === "string" ? [bulbRaw] : [];
        const bulb = exportCells(bulbCells);
        const shaft = exportCells(params.cells as CellId[]);
        if (!bulb || !shaft) {
            warnings.push("the exporter skipped an arrow with a non-grid cell id");
            return true;
        }
        // The line has the bulb cell(s) as its leading entries.
        // A real f-puzzles export does the same (see the matching comment in the importer).
        k.arrow.push({ cells: bulb, lines: [[...bulb, ...shaft]] });
    } else if (use === "clone") {
        const cells = exportCells(params.cells as CellId[]);
        const cloneCells = exportCells(params.cloneCells as CellId[]);
        if (!cells || !cloneCells) {
            warnings.push("the exporter skipped a clone with a non-grid cell id");
            return true;
        }
        k.cloneClues.push({ cells, cloneCells });
    } else if (use === "quadruple") {
        const cells = exportCells(params.cells as CellId[]);
        const values = Array.isArray(params.values) ? (params.values as number[]) : undefined;
        if (!cells || !values) {
            warnings.push("the exporter skipped a quadruple with a non-grid cell id or no values");
            return true;
        }
        k.quadrupleClues.push({ cells, values });
    } else {
        return false;
    }
    return true;
};

/** The dots, markers, flags, sums and negative kinds. Return false when `use` is not one of them. */
const addMarkClue = (k: Clues, use: string, params: Params, size: number, warnings: string[]): boolean => {
    if (use === "kropkiDifference" || use === "kropkiRatio") {
        const cells = exportCells(params.cells as CellId[]);
        if (!cells) {
            warnings.push(`the exporter skipped a ${use} with a non-grid cell id`);
            return true;
        }
        const value = typeof params.value === "number" ? String(params.value) : undefined;
        (use === "kropkiDifference" ? k.difference : k.ratio).push({ cells, ...(value ? { value } : {}) });
    } else if (use === "odd" || use === "even" || use === "minimum" || use === "maximum") {
        const cell = markerCell(params);
        if (!cell) {
            warnings.push(`the exporter skipped a ${use} marker with a non-grid cell id`);
            return true;
        }
        const list = { odd: k.odd, even: k.even, minimum: k.minimumClues, maximum: k.maximumClues }[use];
        list.push({ cell });
    } else if (use === "antiknight" || use === "antiking" || use === "nonconsecutive" || use === "disjointgroups") {
        if (use === "antiknight") k.antiknightFlag = true;
        if (use === "antiking") k.antikingFlag = true;
        if (use === "nonconsecutive") k.nonconsecutiveFlag = true;
        if (use === "disjointgroups") k.disjointgroupsFlag = true;
    } else if (use === "xv") {
        const cells = exportCells(params.cells as CellId[]);
        const marker = params.target === 10 ? "X" : params.target === 5 ? "V" : undefined;
        if (!cells || !marker) {
            warnings.push("the exporter skipped an xv marker with a non-grid cell id or a target it cannot represent");
            return true;
        }
        k.xvClues.push({ cells, value: marker });
    } else if (use === "sandwich") {
        const anchor = sandwichAnchor(params.cells as CellId[], size);
        if (!anchor || typeof params.sum !== "number") {
            warnings.push(
                "the exporter skipped a sandwich with cells that are not a full row or column, or with no sum",
            );
            return true;
        }
        k.sandwichsumClues.push({ cell: anchor, value: String(params.sum) });
    } else if (use === "negativeDifference" || use === "negativeRatio" || use === "negativeXV") {
        k.negativeKinds.add(use === "negativeDifference" ? "difference" : use === "negativeRatio" ? "ratio" : "xv");
    } else {
        return false;
    }
    return true;
};

/** Sort every constraint of the puzzle into the clue lists. A constraint that has no f-puzzles form gets a warning. */
export const collectClues = (def: PuzzleDefinition, size: number, warnings: string[]): Clues => {
    const k: Clues = {
        cage: [],
        thermometer: [],
        arrow: [],
        difference: [],
        ratio: [],
        odd: [],
        even: [],
        minimumClues: [],
        maximumClues: [],
        palindromeLines: [],
        cloneClues: [],
        quadrupleClues: [],
        xvClues: [],
        littlekillersumClues: [],
        sandwichsumClues: [],
        betweenlineLines: [],
        antiknightFlag: false,
        antikingFlag: false,
        nonconsecutiveFlag: false,
        disjointgroupsFlag: false,
        negativeKinds: new Set(),
    };
    for (const spec of def.constraints) {
        if (!isDefinitionRef(spec)) {
            warnings.push(
                "f-puzzles export cannot represent a hand-written primitive constraint. The exporter drops it",
            );
            continue;
        }
        const { use, ...params } = spec;
        if (use === "sudoku") continue; // the grid and the regions above already imply it
        if (addShapeClue(k, use, params, warnings) || addMarkClue(k, use, params, size, warnings)) continue;
        warnings.push(
            `f-puzzles export cannot represent the constraint that uses definition "${use}". The exporter drops it`,
        );
    }
    return k;
};
