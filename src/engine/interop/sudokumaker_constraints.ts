/** Readers for the constraint types of a SudokuMaker puzzle. */

import { findRectangularBoxes } from "@/engine/interop/shared.ts";
import type { CellId, GridGeometrySpec } from "@/engine/runtime/geometry.ts";
import type { ConstraintSpec } from "@/engine/runtime/puzzle.ts";
import type { SudokuMakerConstraint } from "@/engine/interop/sudokumaker_types.ts";
import { idToCell, edgeToCells } from "@/engine/interop/sudokumaker_ids.ts";

/** What the constraint readers change while they read the constraints of one puzzle. */
export interface ImportState {
    width: number;
    height: number;
    warnings: string[];
    constraints: ConstraintSpec[];
    geometry: GridGeometrySpec;
    regions: Record<string, readonly CellId[]> | undefined;
    sudokuRef: ConstraintSpec;
    sawGivensMarker: boolean;
    sawRegionsConstraint: boolean;
}

/** Regions: the box shape (and possibly jigsaw). */
const readRegions = (c: SudokuMakerConstraint, s: ImportState): void => {
    const { width, height, warnings } = s;
    s.sawRegionsConstraint = true;
    // Regions: the box shape (and possibly jigsaw)
    const regionsArr = Array.isArray(c.regions) ? (c.regions as unknown[]) : [];
    const byRegion = new Map<number, CellId[]>();
    for (let i = 0; i < regionsArr.length; i++) {
        const r = regionsArr[i];
        if (typeof r !== "number" || r < 0) continue;
        const group = byRegion.get(r) ?? [];
        group.push(idToCell(i, width));
        byRegion.set(r, group);
    }
    const groups = [...byRegion.values()];
    const rect = width === height ? findRectangularBoxes(width, groups) : undefined;
    if (rect) {
        s.geometry = { type: "grid", width, height, boxWidth: rect.boxWidth, boxHeight: rect.boxHeight };
        s.sudokuRef = { use: "sudoku" };
    } else {
        const named: Record<string, readonly CellId[]> = {};
        for (const [region, cells] of byRegion) named[`fbox:${region}`] = cells;
        s.regions = named;
        s.sudokuRef = { use: "sudoku", boxes: false, extraRegions: Object.keys(named).sort() };
        warnings.push(
            "regions are not a uniform rectangular tiling (jigsaw sudoku). The box constraint is " +
                "correct. The renderer always draws rectangular box lines from the " +
                "grid size. The drawn grid lines do not match these " +
                "regions yet",
        );
    }
};

/** Even and odd markers. */
const readParity = (c: SudokuMakerConstraint, s: ImportState): void => {
    const { width, warnings, constraints } = s;
    const use = c.type === 100 ? "even" : "odd";
    const cellIds = Array.isArray(c.cells) ? (c.cells as unknown[]) : [];
    for (const id of cellIds) {
        if (typeof id !== "number") {
            warnings.push(`the importer skipped a ${use} marker with an unknown cell id`);
            continue;
        }
        constraints.push({ use, cell: idToCell(id, width) });
    }
};

/** Difference and ratio clues on edges (the kropki dots). */
const readDots = (c: SudokuMakerConstraint, s: ImportState): void => {
    const { width, height, warnings, constraints } = s;
    const use = c.type === 200 ? "kropkiDifference" : "kropkiRatio";
    const negative = Array.isArray(c.negative) ? (c.negative as unknown[]) : [];
    if (negative.length > 0) {
        warnings.push(
            `${use} "negative" constraints say that no other such relationship exists ` +
                "anywhere else. The importer does not support this and ignores it",
        );
    }
    const clues = Array.isArray(c.clues) ? (c.clues as unknown[]) : [];
    for (const clue of clues) {
        const edge = (clue as { edge?: unknown })?.edge;
        const value = (clue as { value?: unknown })?.value;
        if (typeof edge !== "number") {
            warnings.push(`the importer skipped a ${use} clue with no edge id`);
            continue;
        }
        const pair = edgeToCells(edge, width, height);
        if (!pair) {
            warnings.push(`the importer skipped a ${use} clue with an invalid edge id`);
            continue;
        }
        constraints.push({ use, cells: pair, ...(typeof value === "number" ? { value } : {}) });
    }
};

/** Thermometers. */
const readThermometers = (c: SudokuMakerConstraint, s: ImportState): void => {
    const { width, warnings, constraints } = s;
    const thermos = Array.isArray(c.thermometers) ? (c.thermometers as unknown[]) : [];
    for (const line of thermos) {
        if (!Array.isArray(line) || line.length < 2 || !line.every((id) => typeof id === "number")) {
            warnings.push("the importer skipped a thermometer with an unknown shape");
            continue;
        }
        constraints.push({
            use: "thermometer",
            cells: line.map((id) => idToCell(id, width)),
        });
    }
};

/** Killer cages. */
const readCages = (c: SudokuMakerConstraint, s: ImportState): void => {
    const { width, warnings, constraints } = s;
    const cages = Array.isArray(c.cages) ? (c.cages as unknown[]) : [];
    for (const cage of cages) {
        const cellIds = (cage as { cells?: unknown })?.cells;
        if (!Array.isArray(cellIds) || !cellIds.every((id) => typeof id === "number")) {
            warnings.push("the importer skipped a killer cage with an unknown shape");
            continue;
        }
        const sum = (cage as { value?: unknown })?.value;
        constraints.push({
            use: "killer",
            cells: cellIds.map((id) => idToCell(id, width)),
            ...(typeof sum === "number" ? { sum } : {}),
        });
    }
};

/** Arrows with their bulbs. */
const readArrows = (c: SudokuMakerConstraint, s: ImportState): void => {
    const { width, warnings, constraints } = s;
    const groups = Array.isArray(c.bulbsWithArrows) ? (c.bulbsWithArrows as unknown[]) : [];
    for (const group of groups) {
        const bulbIdsRaw = (group as { bulbCells?: unknown })?.bulbCells;
        const bulbIds = Array.isArray(bulbIdsRaw) ? (bulbIdsRaw as unknown[]) : [];
        if (!bulbIds.every((id) => typeof id === "number")) {
            warnings.push("the importer skipped an arrow with an unknown bulb");
            continue;
        }
        const bulb = bulbIds.map((id) => idToCell(id, width));
        const arrows = (group as { arrows?: unknown })?.arrows;
        for (const line of Array.isArray(arrows) ? (arrows as unknown[]) : []) {
            if (!Array.isArray(line) || line.length === 0 || !line.every((id) => typeof id === "number")) {
                warnings.push("the importer skipped an arrow line with an unknown shape");
                continue;
            }
            const cells = line.map((id) => idToCell(id, width));
            // Assumption: the line includes the bulb cell(s) as leading entries.
            // This is not verified against a real exported arrow (the sample used to build this has none).
            // It matches the own Thermometer convention of this format ("bulb -> tip", bulb included).
            // It also matches the equivalent f-puzzles bug that was fixed earlier in the interop work.
            // Verify it with real data, the same way as that bug was found.
            const resolvedBulb = bulb.length > 0 ? bulb : [cells[0]];
            const shaft = cells.slice(resolvedBulb.length);
            if (shaft.length === 0) {
                warnings.push("the importer skipped an arrow with an empty shaft");
                continue;
            }
            constraints.push({
                use: "arrow",
                bulb: resolvedBulb.length === 1 ? resolvedBulb[0] : resolvedBulb,
                cells: shaft,
            });
        }
    }
};

/** Reads one constraint of the puzzle. A type that the importer does not know is a warning. */
export const readConstraint = (c: SudokuMakerConstraint, s: ImportState): void => {
    switch (c.type) {
        case 0: // Givens: the "normal sudoku rules apply" marker (rows/cols)
            s.sawGivensMarker = true;
            break;
        case 1:
            readRegions(c, s);
            break;
        case 100: // Even
        case 101: // Odd
            readParity(c, s);
            break;
        case 200: // Difference
        case 201: // Ratio
            readDots(c, s);
            break;
        case 300:
            readThermometers(c, s);
            break;
        case 301:
            readCages(c, s);
            break;
        case 408:
            readArrows(c, s);
            break;
        default:
            s.warnings.push(`the importer does not support constraint type ${c.type} and ignores it`);
    }
};
