import { decompressFromBase64 } from "lz-string";
import { importFPuzzles } from "@/engine/interop/fpuzzles.ts";
import { globalRules } from "@/engine/interop/sudokupad_global.ts";
import { extraFpuzRules, READ_KEYS } from "@/engine/interop/sudokupad_fpuz.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { isDefinitionRef, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { SCL_INPUT_CHARS, isRecord } from "./sudokupad_read.ts";
import { type SudokuPadImport, GRID } from "./sudokupad_helpers.ts";

export const importFpuz = (payload: string, options: { sourceId?: string }): SudokuPadImport | Error => {
    if (payload.length > SCL_INPUT_CHARS) return new Error("the SudokuPad data is too long");
    // SudokuPad serves the payload URL-encoded when it has `+`, `/` or `=` in it.
    let decoded = payload;
    try {
        decoded = decodeURIComponent(payload);
    } catch {
        // Not URL-encoded after all: use it as it is.
    }
    const result = importFPuzzles(decoded);
    if (result instanceof Error) return result;
    const { metadata } = result.puzzle;
    // The clue types that the f-puzzles importer ignores.
    let raw: unknown;
    try {
        raw = JSON.parse(decompressFromBase64(decoded) ?? "null");
    } catch {
        raw = undefined;
    }
    const geometry = result.puzzle.geometry as { width?: number; boxWidth?: number; boxHeight?: number };
    const regionOf = new Map<CellId, string>();
    for (const [name, cells] of Object.entries(result.puzzle.regions ?? {}))
        for (const c of cells as CellId[]) regionOf.set(c, name);
    const boxOf = (id: CellId): string => {
        const named = regionOf.get(id);
        if (named !== undefined) return named;
        const m = /^r(\d+)c(\d+)$/.exec(id);
        if (!m || !geometry.boxWidth || !geometry.boxHeight) return "none";
        return `${Math.floor((Number(m[1]) - 1) / geometry.boxHeight)}:${Math.floor((Number(m[2]) - 1) / geometry.boxWidth)}`;
    };
    const extra = isRecord(raw)
        ? extraFpuzRules(raw, {
              size: geometry.width ?? GRID,
              solution: result.puzzle.solution,
              rulesText: result.puzzle.metadata.description ?? "",
              boxOf,
          })
        : undefined;
    // Rules over the whole grid that only the rules text names.
    const size = geometry.width ?? GRID;
    const global = result.puzzle.solution
        ? globalRules({
              size,
              solution: result.puzzle.solution,
              rulesText: result.puzzle.metadata.description ?? "",
              cellAt: (r, c) => (r >= 0 && c >= 0 && r < size && c < size ? `r${r + 1}c${c + 1}` : undefined),
              box:
                  geometry.boxWidth && geometry.boxHeight && regionOf.size === 0
                      ? { boxWidth: geometry.boxWidth, boxHeight: geometry.boxHeight }
                      : undefined,
              have: new Set(result.puzzle.constraints.filter(isDefinitionRef).map((k) => String(k.use))),
          })
        : undefined;
    const puzzle: PuzzleDefinition = {
        ...result.puzzle,
        metadata: { ...metadata, ...(options.sourceId ? { source: `https://sudokupad.app/${options.sourceId}` } : {}) },
        ...(extra && extra.objects.length > 0 ? { objects: [...(result.puzzle.objects ?? []), ...extra.objects] } : {}),
        ...(extra && extra.rules.length > 0 ? { constraints: [...result.puzzle.constraints, ...extra.rules] } : {}),
    };
    const kept = result.warnings.filter((w) => {
        const key = /^the importer does not support clue type "(.+)" and ignores it$/.exec(w)?.[1];
        return key === undefined || !READ_KEYS.has(key);
    });
    return { puzzle, warnings: [...kept, ...(extra?.warnings ?? []), ...(global?.warnings ?? [])] };
};
