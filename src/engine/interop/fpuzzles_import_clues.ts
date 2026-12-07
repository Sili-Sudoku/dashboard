/** The clue sections of an f-puzzles import. Each section adds constraints and warnings to the shared lists. */

import { GridGeometry, type CellId } from "@/engine/runtime/geometry.ts";
import type { ConstraintSpec } from "@/engine/runtime/puzzle.ts";
import {
    type FPuzzlesCellsClue,
    type FPuzzlesLinesClue,
    type FPuzzlesArrowClue,
    type FPuzzlesCloneClue,
    type FPuzzlesQuadrupleClue,
    type FPuzzlesCellClue,
    type FPuzzlesOutsideClue,
    type FPuzzlesLittleKillerClue,
    toProjectCell,
    mapCells,
    outsideCellCoords,
    sandwichCellsFromAnchor,
    littleKillerCellsFromAnchor,
} from "@/engine/interop/fpuzzles_format.ts";
import type { Layout } from "@/engine/interop/fpuzzles_import_layout.ts";

export interface ClueContext {
    src: Record<string, unknown>;
    size: number;
    layout: Layout;
    warnings: string[];
    constraints: ConstraintSpec[];
}

/** The entries of the "negative" array change with the exporter.
 *  Map the synonyms seen in real files to the canonical kind that already has its own importer branch
 *  (kropki difference, kropki ratio, xv). Do this before the lookup of its pairs. */
const NEGATIVE_KIND_ALIASES: Record<string, "difference" | "ratio" | "xv"> = {
    difference: "difference",
    differentpair: "difference",
    nonconsecutive: "difference",
    ratio: "ratio",
    xv: "xv",
};

/** Rules on the whole grid, and the clues that are made of cells or lines. */
export const readShapeClues = ({ src, layout, warnings, constraints }: ClueContext) => {
    const { geometry, regions } = layout;
    if (src.antiknight) constraints.push({ use: "antiknight" });
    if (src.antiking) constraints.push({ use: "antiking" });
    if (src.nonconsecutive) constraints.push({ use: "nonconsecutive" });
    if (src.disjointgroups) {
        // disjointgroups reads the own box:N selectors of the geometry.
        // So it is valid only when those selectors match the real boxes of the puzzle
        // (not jigsaw, and not degenerate or disabled).
        const boxesUsable = !regions || Object.keys(regions).every((name) => name.startsWith("diagonal:"));
        const probeGeometry = boxesUsable ? new GridGeometry(geometry) : undefined;
        if (probeGeometry?.resolveRegion("box:0")) {
            constraints.push({ use: "disjointgroups" });
        } else {
            warnings.push(
                "disjointgroups: the grid has no uniform box layout to pair positions across. The importer omits it",
            );
        }
    }

    for (const clue of (src.killercage as FPuzzlesCellsClue[] | undefined) ?? []) {
        const cells = mapCells(clue.cells);
        if (!cells) {
            warnings.push("the importer skipped a cage with an unknown cell id");
            continue;
        }
        const sum = typeof clue.value === "string" ? Number(clue.value) : clue.value;
        constraints.push({ use: "killer", cells, ...(typeof sum === "number" && Number.isFinite(sum) ? { sum } : {}) });
    }

    for (const clue of (src.thermometer as FPuzzlesLinesClue[] | undefined) ?? []) {
        for (const line of clue.lines ?? []) {
            const cells = mapCells(line);
            if (!cells || cells.length < 2) {
                warnings.push("the importer skipped a thermometer line with an unknown cell id or too few cells");
                continue;
            }
            constraints.push({ use: "thermometer", cells });
        }
    }

    for (const clue of (src.arrow as FPuzzlesArrowClue[] | undefined) ?? []) {
        const bulbCells = clue.cells ? mapCells(clue.cells) : undefined;
        if (clue.cells && !bulbCells) {
            warnings.push("the importer skipped an arrow with an unknown bulb cell");
            continue;
        }
        for (const line of clue.lines ?? []) {
            const cells = mapCells(line);
            if (!cells || cells.length === 0) {
                warnings.push("the importer skipped an arrow line with an unknown cell id");
                continue;
            }
            // The leading cell(s) of the line are always the bulb. "cells" can repeat them or not.
            // A real f-puzzles export confirmed this: an arrow with a one-cell bulb
            // has lines: [[bulb, ...shaft]] and cells: [bulb] at the same time.
            // So the shaft is always the line with the bulb cell(s) removed from the front.
            // It is never the full line.
            const bulb = bulbCells && bulbCells.length > 0 ? bulbCells : [cells[0]];
            const shaft = cells.slice(bulb.length);
            if (shaft.length === 0) {
                warnings.push("the importer skipped an arrow with an empty shaft");
                continue;
            }
            constraints.push({ use: "arrow", bulb: bulb.length === 1 ? bulb[0] : bulb, cells: shaft });
        }
    }
};

/** The little killer, sandwich, between, palindrome, clone and quadruple clues. */
const readLineClues = ({ src, size, warnings, constraints }: ClueContext) => {
    for (const clue of (src.littlekillersum as FPuzzlesLittleKillerClue[] | undefined) ?? []) {
        const anchor = outsideCellCoords(clue.cell);
        const cells = anchor && littleKillerCellsFromAnchor(anchor, clue.direction, size);
        if (!cells) {
            warnings.push("the importer skipped a littlekillersum with an unknown anchor cell or direction");
            continue;
        }
        const sum = typeof clue.value === "string" ? Number(clue.value) : clue.value;
        if (typeof sum !== "number" || !Number.isFinite(sum)) {
            warnings.push("the importer skipped a littlekillersum with no numeric sum");
            continue;
        }
        constraints.push({ use: "killer", cells, sum, distinct: false });
    }

    for (const clue of (src.sandwichsum as FPuzzlesOutsideClue[] | undefined) ?? []) {
        const anchor = outsideCellCoords(clue.cell);
        const cells = anchor && sandwichCellsFromAnchor(anchor, size);
        if (!cells) {
            warnings.push("the importer skipped a sandwichsum with an unknown anchor cell");
            continue;
        }
        const sum = typeof clue.value === "string" ? Number(clue.value) : clue.value;
        if (typeof sum !== "number" || !Number.isFinite(sum)) {
            warnings.push("the importer skipped a sandwichsum with no numeric sum");
            continue;
        }
        constraints.push({ use: "sandwich", cells, sum });
    }

    for (const clue of (src.betweenline as FPuzzlesLinesClue[] | undefined) ?? []) {
        for (const line of clue.lines ?? []) {
            const cells = mapCells(line);
            if (!cells || cells.length < 3) {
                warnings.push("the importer skipped a betweenline with an unknown cell id or too few cells");
                continue;
            }
            constraints.push({ use: "betweenline", cells });
        }
    }

    for (const clue of (src.palindrome as FPuzzlesLinesClue[] | undefined) ?? []) {
        for (const line of clue.lines ?? []) {
            const cells = mapCells(line);
            if (!cells || cells.length < 2) {
                warnings.push("the importer skipped a palindrome line with an unknown cell id or too few cells");
                continue;
            }
            constraints.push({ use: "palindrome", cells });
        }
    }

    for (const clue of (src.clone as FPuzzlesCloneClue[] | undefined) ?? []) {
        const cells = mapCells(clue.cells);
        const cloneCells = mapCells(clue.cloneCells);
        if (!cells || !cloneCells || cells.length !== cloneCells.length) {
            warnings.push("the importer skipped a clone with unknown or mismatched cells");
            continue;
        }
        constraints.push({ use: "clone", cells, cloneCells });
    }

    for (const clue of (src.quadruple as FPuzzlesQuadrupleClue[] | undefined) ?? []) {
        const cells = mapCells(clue.cells);
        if (!cells || !Array.isArray(clue.values) || clue.values.length === 0) {
            warnings.push("the importer skipped a quadruple with unknown cells or no values");
            continue;
        }
        constraints.push({ use: "quadruple", cells, values: clue.values });
    }
};

/** The kropki, marker, sum, between, palindrome, clone, quadruple and xv clues. Return the pairs that the xv, difference
 *  and ratio clues name, so that the "negative" clues can leave them out. */
export const readValueClues = (ctx: ClueContext) => {
    const { src, warnings, constraints } = ctx;
    const explicitDifferencePairs: CellId[][] = [];
    const explicitRatioPairs: CellId[][] = [];
    const importDot = (
        use: "kropkiDifference" | "kropkiRatio",
        clues: readonly FPuzzlesCellsClue[] | undefined,
        explicitPairs: CellId[][],
    ) => {
        for (const clue of clues ?? []) {
            const cells = mapCells(clue.cells);
            if (!cells || cells.length !== 2) {
                warnings.push(`the importer skipped a ${use} dot with unexpected cells`);
                continue;
            }
            explicitPairs.push(cells);
            const value = typeof clue.value === "string" ? Number(clue.value) : clue.value;
            constraints.push({
                use,
                cells,
                ...(typeof value === "number" && Number.isFinite(value) && value > 0 ? { value } : {}),
            });
        }
    };
    importDot("kropkiDifference", src.difference as FPuzzlesCellsClue[] | undefined, explicitDifferencePairs);
    importDot("kropkiRatio", src.ratio as FPuzzlesCellsClue[] | undefined, explicitRatioPairs);

    const importCellMarker = (
        use: "odd" | "even" | "minimum" | "maximum",
        clues: readonly FPuzzlesCellClue[] | undefined,
    ) => {
        for (const clue of clues ?? []) {
            const raw = typeof clue === "string" ? clue : clue.cell;
            const cell = toProjectCell(raw);
            if (!cell) {
                warnings.push(`the importer skipped a ${use} marker with an unknown cell id`);
                continue;
            }
            constraints.push({ use, cell });
        }
    };
    importCellMarker("odd", src.odd as FPuzzlesCellClue[] | undefined);
    importCellMarker("even", src.even as FPuzzlesCellClue[] | undefined);
    importCellMarker("minimum", src.minimum as FPuzzlesCellClue[] | undefined);
    importCellMarker("maximum", src.maximum as FPuzzlesCellClue[] | undefined);

    readLineClues(ctx);
    const explicitXVPairs: CellId[][] = [];
    for (const clue of (src.xv as FPuzzlesCellsClue[] | undefined) ?? []) {
        const cells = mapCells(clue.cells);
        const target = clue.value === "X" ? 10 : clue.value === "V" ? 5 : undefined;
        if (!cells || cells.length !== 2 || target === undefined) {
            warnings.push("the importer skipped an xv marker with unknown cells or an unknown marker");
            continue;
        }
        explicitXVPairs.push(cells);
        constraints.push({ use: "xv", cells, target });
    }
    return { explicitDifferencePairs, explicitRatioPairs, explicitXVPairs };
};

/** The "negative" constraints, and a warning for each key that the importer does not know. */
export const readNegativeClues = (
    { src, warnings, constraints }: ClueContext,
    pairs: ReturnType<typeof readValueClues>,
    knownKeys: ReadonlySet<string>,
) => {
    const { explicitDifferencePairs, explicitRatioPairs, explicitXVPairs } = pairs;
    const negativeKindsSeen = new Set<"difference" | "ratio" | "xv">();
    for (const raw of (src.negative as unknown[] | undefined) ?? []) {
        if (typeof raw !== "string") {
            warnings.push(`the importer ignored "negative" entry ${JSON.stringify(raw)} because it is not a string`);
            continue;
        }
        const kind = NEGATIVE_KIND_ALIASES[raw.toLowerCase()];
        if (!kind) {
            warnings.push(`the importer ignored "negative" entry "${raw}" because it is not a known kind`);
            continue;
        }
        if (negativeKindsSeen.has(kind)) continue;
        negativeKindsSeen.add(kind);
        if (kind === "difference") {
            constraints.push({ use: "negativeDifference", excludePairs: explicitDifferencePairs });
        } else if (kind === "ratio") {
            constraints.push({ use: "negativeRatio", excludePairs: explicitRatioPairs });
        } else {
            constraints.push({ use: "negativeXV", excludePairs: explicitXVPairs });
        }
    }

    for (const key of Object.keys(src)) {
        if (!knownKeys.has(key)) {
            warnings.push(`the importer does not support clue type "${key}" and ignores it`);
        }
    }
};
