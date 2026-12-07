/** The types of the SudokuMaker format, and its version. */

import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

export interface SudokuMakerCell {
    given?: boolean;
    value?: number;
}

export interface SudokuMakerConstraint {
    type: number;
    [key: string]: unknown;
}

export interface SudokuMakerPuzzle {
    name?: string;
    author?: string;
    comment?: string;
    type?: "sudoku" | "custom";
    size?: number;
    width?: number;
    height?: number;
    minDigit?: number;
    maxDigit?: number;
    cells: SudokuMakerCell[];
    constraints: SudokuMakerConstraint[];
}

export interface SudokuMakerExport {
    formatVersion: string;
    puzzle: SudokuMakerPuzzle;
}

export interface ImportResult {
    puzzle: PuzzleDefinition;
    warnings: readonly string[];
}

export interface ExportResult {
    data: SudokuMakerExport;
    warnings: readonly string[];
}

export const FORMAT_VERSION = "1.6.0";
