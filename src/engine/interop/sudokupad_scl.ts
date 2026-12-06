import { LIMITS } from "@/engine/runtime/serialization.ts";
import { slugify } from "@/engine/interop/shared.ts";
import { type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { type SudokuPadImport } from "./sudokupad_helpers.ts";
import { readHeader, readCanvas } from "./sudokupad_scl_start.ts";
import { readCages, readSpecialCages } from "./sudokupad_scl_cages.ts";
import { declareOverlayState } from "./sudokupad_scl_overlay_state.ts";
import { readOverlays, declareUnderlayState } from "./sudokupad_scl_overlays.ts";
import { readUnderlays, readGeometry } from "./sudokupad_scl_underlays.ts";
import { readArrows } from "./sudokupad_scl_arrows.ts";
import { readSolution, readCellArrows } from "./sudokupad_scl_cells.ts";
import { readMarks } from "./sudokupad_scl_marks.ts";
import { readHotCages, readDots } from "./sudokupad_scl_rules.ts";
import { readOutsideArrows, readOutsideLines } from "./sudokupad_scl_outside.ts";
import { readLines, readLineRules } from "./sudokupad_scl_lines.ts";

/** An `scl` SudokuPad puzzle. */
export const importScl = (input: unknown, options: { sourceId?: string }): SudokuPadImport | Error => {
    const c0 = readHeader(input);
    if (c0 instanceof Error) return c0;
    const c1 = { ...c0, ...readCanvas(c0) };
    const c2 = { ...c1, ...readCages(c1) };
    const c3 = { ...c2, ...declareOverlayState(c2) };
    const c4 = { ...c3, ...readOverlays(c3) };
    const c5 = { ...c4, ...declareUnderlayState(c4) };
    const c6 = { ...c5, ...readUnderlays(c5) };
    const c7 = { ...c6, ...readGeometry(c6) };
    const c8 = { ...c7, ...readArrows(c7) };
    const c9 = { ...c8, ...readSolution(c8) };
    const c10 = { ...c9, ...readMarks(c9) };
    const c11 = { ...c10, ...readSpecialCages(c10) };
    const c12 = { ...c11, ...readCellArrows(c11) };
    const c13 = { ...c12, ...readHotCages(c12) };
    const c14 = { ...c13, ...readDots(c13) };
    const c15 = { ...c14, ...readOutsideArrows(c14) };
    const c16 = { ...c15, ...readOutsideLines(c15) };
    const c17 = { ...c16, ...readLines(c16) };
    const c18 = { ...c17, ...readLineRules(c17) };
    const { meta, warnings, single, N, constraints, rules, objects, regions, geometry, solution, givens, title, text } =
        c18;
    const puzzle: PuzzleDefinition = {
        version: 1,
        metadata: {
            id: slugify(title).slice(0, LIMITS.id),
            title: title.slice(0, LIMITS.title),
            ...(text(meta.author, LIMITS.author) ? { author: text(meta.author, LIMITS.author) } : {}),
            ...(options.sourceId ? { source: `https://sudokupad.app/${options.sourceId}` } : {}),
            ...(text(meta.rules, LIMITS.description, true)
                ? { description: text(meta.rules, LIMITS.description, true) }
                : {}),
            tags: ["sudoku", "variant"],
        },
        geometry,
        domain: { values: Array.from({ length: N }, (_, i) => i + 1) },
        ...(Object.keys(regions).length > 0 || !single ? { regions } : {}),
        ...(Object.keys(givens).length > 0 ? { givens } : {}),
        objects,
        constraints: [...constraints, ...rules],
        ...(solution ? { solution } : {}),
        presentation: { cellSize: 48 },
    };
    return { puzzle, warnings };
};
