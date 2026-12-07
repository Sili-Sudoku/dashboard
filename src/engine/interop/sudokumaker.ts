/**
 * SudokuMaker (sudokumaker.app) JSON interop (import/export).
 * This adapter is isolated, like `interop/fpuzzles.ts`: nothing in `src/engine/runtime` or `src/engine/definitions` knows the
 * format exists.
 *
 * The shape was reconstructed from the build of the live app (the sandbox has no route to sudokumaker.app),
 * and one real share link verified it: base64url-decode the payload, drop the leading "D", raw-inflate it.
 * A leading "N" marks a legacy lz-string payload (`compressToEncodedURIComponent`).
 *
 * The scope is partial: classic sudoku (jigsaw regions), givens, killer cages, thermometers, arrows,
 * kropki-equivalent dots (the Difference/Ratio edge clues), and odd/even markers.
 * The importer warns about any other data, and so does the exporter for a constraint it cannot represent.
 * It never drops data silently.
 */

import { LIMITS } from "@/engine/runtime/serialization.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { slugify } from "@/engine/interop/shared.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import type { ImportResult, SudokuMakerPuzzle } from "@/engine/interop/sudokumaker_types.ts";
import { decodePayload, extractSharePayload } from "@/engine/interop/sudokumaker_codec.ts";
import { idToCell } from "@/engine/interop/sudokumaker_ids.ts";
import { readConstraint, type ImportState } from "@/engine/interop/sudokumaker_constraints.ts";

export type { SudokuMakerExport, ImportResult, ExportResult } from "@/engine/interop/sudokumaker_types.ts";
export { exportSudokuMaker } from "@/engine/interop/sudokumaker_export.ts";
export { encodeSudokuMakerShareLink } from "@/engine/interop/sudokumaker_codec.ts";

export const importSudokuMaker = (input: unknown): ImportResult | Error => {
    let data: unknown = input;
    if (typeof input === "string") {
        const trimmed = input.trim();
        if (trimmed.length > LIMITS.jsonChars) return new Error("the input is too long");
        if (trimmed.startsWith("{")) {
            try {
                data = JSON.parse(trimmed);
            } catch (err) {
                return new Error(`invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
            }
        } else {
            const decoded = decodePayload(extractSharePayload(trimmed));
            if (decoded instanceof Error) return decoded;
            try {
                data = JSON.parse(decoded);
            } catch (err) {
                return new Error(`invalid JSON after decoding: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }
    if (typeof data !== "object" || data === null) return new Error("SudokuMaker input must be an object");
    const root = data as Record<string, unknown>;

    const puzzleRaw = root.puzzle;
    if (typeof puzzleRaw !== "object" || puzzleRaw === null) return new Error('"puzzle" must be an object');
    const src = puzzleRaw as SudokuMakerPuzzle;

    const isCustom = src.type === "custom";
    const size = typeof src.size === "number" ? src.size : 9;
    const width = isCustom ? (typeof src.width === "number" ? src.width : 9) : size;
    const height = isCustom ? (typeof src.height === "number" ? src.height : 9) : size;
    const minDigit = typeof src.minDigit === "number" ? src.minDigit : 1;
    const maxDigit = typeof src.maxDigit === "number" ? src.maxDigit : 9;

    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        return new Error("puzzle width/height must be positive integers");
    }
    if (!Number.isInteger(minDigit) || !Number.isInteger(maxDigit) || maxDigit < minDigit) {
        return new Error("puzzle minDigit and maxDigit must be integers. maxDigit must not be less than minDigit");
    }

    const cellsRaw = src.cells;
    if (!Array.isArray(cellsRaw) || cellsRaw.length !== width * height) {
        return new Error(`"cells" must be an array with width*height items (${width * height})`);
    }

    const warnings: string[] = [];
    const domain = Array.from({ length: maxDigit - minDigit + 1 }, (_, i) => minDigit + i);
    const givens: Record<CellId, number> = {};
    for (let i = 0; i < cellsRaw.length; i++) {
        const c = cellsRaw[i];
        if (c && c.given && typeof c.value === "number") {
            givens[idToCell(i, width)] = c.value;
        }
    }

    const state: ImportState = {
        width,
        height,
        warnings,
        constraints: [],
        geometry: { type: "grid", width, height },
        regions: undefined,
        sudokuRef: { use: "sudoku", boxes: false },
        sawGivensMarker: false,
        sawRegionsConstraint: false,
    };
    for (const c of Array.isArray(src.constraints) ? src.constraints : []) {
        if (typeof c?.type !== "number") continue;
        readConstraint(c, state);
    }
    const { constraints, geometry, regions, sudokuRef, sawGivensMarker, sawRegionsConstraint } = state;

    if (sawGivensMarker) constraints.unshift(sudokuRef);
    else if (sawRegionsConstraint) {
        warnings.push(
            'the puzzle has a Regions constraint but no "normal sudoku rules" marker. The importer applies it as a box-only constraint',
        );
        constraints.unshift(sudokuRef);
    }

    let solution: Record<CellId, number> | undefined;
    const exportBlock = (root.puzzle as { export?: { sudokuPad?: { solution?: unknown } } })?.export;
    const rawSolution = exportBlock?.sudokuPad?.solution;
    if (Array.isArray(rawSolution) && rawSolution.length === width * height) {
        const parsed = (rawSolution as unknown[]).map((v) => (typeof v === "string" ? Number(v) : v));
        if (parsed.every((v): v is number => typeof v === "number" && Number.isFinite(v) && domain.includes(v))) {
            solution = {};
            for (let i = 0; i < parsed.length; i++) solution[idToCell(i, width)] = parsed[i];
        } else {
            warnings.push('"export.sudokuPad.solution" is present but not valid. The importer ignores it');
        }
    }

    const title = typeof src.name === "string" && src.name.length > 0 ? src.name : "Imported SudokuMaker puzzle";
    const puzzle: PuzzleDefinition = {
        version: 1,
        metadata: {
            id: `sudokumaker-${slugify(title)}`,
            title,
            ...(typeof src.author === "string" && src.author ? { author: src.author } : {}),
            ...(typeof src.comment === "string" && src.comment ? { description: src.comment } : {}),
        },
        geometry,
        domain: { values: domain },
        ...(regions ? { regions } : {}),
        ...(Object.keys(givens).length > 0 ? { givens } : {}),
        constraints,
        ...(solution ? { solution } : {}),
    };

    return { puzzle, warnings };
};
