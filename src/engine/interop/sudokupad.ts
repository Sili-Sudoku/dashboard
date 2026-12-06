/**
 * SudokuPad import. SudokuPad stores a puzzle in its own "scl" format: `scl` + an lz-string (base64) payload of JSON.
 * `https://sudokupad.app/api/puzzle/<id>` returns that text for a short id (see the dev proxy in `vite.config.ts`).
 * This adapter is isolated, like the other files in `src/engine/interop`: nothing in `src/engine/runtime` or `src/engine/definitions`
 * knows the format exists. It is pure. It does not fetch.
 *
 * The scope is what one puzzle ("SudokuCon Banner", 36 9x9 grids, SudokuMaker-authored) uses, and no more:
 * 9x9 grids with standard boxes, killer cages, arrows, thermometers, the five coloured line kinds, between lines,
 * dots, X/V, quadruple circles, emoji extra regions, givens and the solution. The colour of a line selects the rule,
 * and the table of colours (`LINE_KINDS`) is the one that this puzzle's rules text describes.
 * Anything else is reported in `warnings`. The importer never drops data silently.
 *
 * Coordinates in the file are `[row, col]` in cell units, 0-based, so a cell centre is at `.5`.
 * Lines run between cell centres. They jump over cells that are not in a grid.
 */

import { isDefinitionRef, isNamedRule } from "@/engine/runtime/puzzle.ts";
import { demoteBrokenRules } from "@/engine/interop/sudokupad_demote.ts";
import { unreadRuleNames } from "@/engine/interop/sudokupad_rules.ts";
import { importFpuz } from "./sudokupad_fpuz_import.ts";
import { importScl } from "./sudokupad_scl.ts";
import type { SudokuPadImport } from "./sudokupad_helpers.ts";

export type { SudokuPadImport };
export { extractSudokuPadId } from "./sudokupad_read.ts";

/**
 * A SudokuPad puzzle: `scl` data, or `fpuz` data (the f-puzzles format with a prefix, which SudokuPad serves for the
 * puzzles that were made there). A puzzle without a stored solution is refused: nothing could check that the
 * import is the same puzzle, and a puzzle that has none is a sign of unfinished data.
 */
export const importSudokuPad = (
    input: unknown,
    options: { sourceId?: string; demote?: boolean } = {},
): SudokuPadImport | Error => {
    const text = typeof input === "string" ? input.trim() : "";
    let imported = text.startsWith("fpuz") ? importFpuz(text.slice(4), options) : importScl(input, options);
    if (imported instanceof Error) return imported;
    if (!imported.puzzle.solution) return new Error("this puzzle has no stored solution, so it cannot be imported");
    const demoted =
        options.demote === false ? { puzzle: imported.puzzle, warnings: [] } : demoteBrokenRules(imported.puzzle);
    if (demoted.puzzle !== imported.puzzle || demoted.warnings.length > 0)
        imported = { ...imported, puzzle: demoted.puzzle, warnings: [...imported.warnings, ...demoted.warnings] };
    const builtNames = imported.puzzle.constraints.map((k) =>
        isNamedRule(k) ? (k.name ?? "") : isDefinitionRef(k) ? k.use : "",
    );
    const unread = unreadRuleNames(imported.puzzle.metadata.description ?? "", builtNames);
    if (unread.length === 0) return imported;
    const names = unread.map((n) => `"${n}"`).join(", ");
    return {
        ...imported,
        warnings: [...imported.warnings, `the rules name ${names}, which are not imported: recreate them by hand`],
    };
};
