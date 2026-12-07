/** PuzzleDefinition -> f-puzzles JSON and share links. See `fpuzzles.ts` for what is covered. */

import { compressToBase64 } from "lz-string";
import { GridGeometry, type CellId } from "@/engine/runtime/geometry.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { type FPuzzlesCell, type FPuzzlesExport, type ExportResult } from "@/engine/interop/fpuzzles_format.ts";
import { collectClues } from "@/engine/interop/fpuzzles_export_clues.ts";

export const exportFPuzzles = (def: PuzzleDefinition): ExportResult | Error => {
    if (def.geometry.type !== "grid") return new Error("f-puzzles export supports only grid geometries");
    const { width, height } = def.geometry;
    if (width !== height) return new Error("f-puzzles export supports only square grids");
    const size = width;

    const warnings: string[] = [];
    const geometry = new GridGeometry(def.geometry);

    const diagonalPlus = Object.keys(def.regions ?? {}).includes("diagonal:bltr");
    const diagonalMinus = Object.keys(def.regions ?? {}).includes("diagonal:tlbr");

    const regionOf = new Map<CellId, number>();
    const jigsawEntries = Object.entries(def.regions ?? {}).filter(([name]) => name.startsWith("fbox:"));
    if (jigsawEntries.length > 0) {
        for (const [name, cells] of jigsawEntries) {
            const region = Number(name.slice("fbox:".length));
            for (const cell of cells) regionOf.set(cell, region);
        }
    } else {
        const boxesAcross = Math.ceil(geometry.width / geometry.boxWidth);
        const boxesDown = Math.ceil(geometry.height / geometry.boxHeight);
        for (let i = 0; i < boxesAcross * boxesDown; i++) {
            for (const cell of geometry.resolveRegion(`box:${i}`) ?? []) regionOf.set(cell, i);
        }
    }

    const grid: FPuzzlesCell[][] = [];
    for (let r = 0; r < size; r++) {
        const row: FPuzzlesCell[] = [];
        for (let c = 0; c < size; c++) {
            const cell: CellId = `r${r + 1}c${c + 1}`;
            const given = def.givens?.[cell];
            const fc: FPuzzlesCell = {};
            if (given !== undefined) {
                fc.value = given;
                fc.given = true;
            }
            const region = regionOf.get(cell);
            if (region !== undefined) fc.region = region;
            row.push(fc);
        }
        grid.push(row);
    }

    const {
        cage,
        thermometer,
        arrow,
        difference,
        ratio,
        odd,
        even,
        minimumClues,
        maximumClues,
        palindromeLines,
        cloneClues,
        quadrupleClues,
        xvClues,
        littlekillersumClues,
        sandwichsumClues,
        betweenlineLines,
        antiknightFlag,
        antikingFlag,
        nonconsecutiveFlag,
        disjointgroupsFlag,
        negativeKinds,
    } = collectClues(def, size, warnings);
    const data: FPuzzlesExport = {
        size,
        grid,
        title: def.metadata.title,
        ...(def.metadata.author ? { author: def.metadata.author } : {}),
        ...(def.metadata.description ? { ruleset: def.metadata.description } : {}),
        ...(cage.length > 0 ? { killercage: cage } : {}),
        ...(thermometer.length > 0 ? { thermometer } : {}),
        ...(arrow.length > 0 ? { arrow } : {}),
        ...(difference.length > 0 ? { difference } : {}),
        ...(ratio.length > 0 ? { ratio } : {}),
        ...(odd.length > 0 ? { odd } : {}),
        ...(even.length > 0 ? { even } : {}),
        ...(diagonalPlus ? { "diagonal+": true } : {}),
        ...(diagonalMinus ? { "diagonal-": true } : {}),
        ...(antiknightFlag ? { antiknight: true } : {}),
        ...(antikingFlag ? { antiking: true } : {}),
        ...(nonconsecutiveFlag ? { nonconsecutive: true } : {}),
        ...(disjointgroupsFlag ? { disjointgroups: true } : {}),
        ...(palindromeLines.length > 0 ? { palindrome: palindromeLines } : {}),
        ...(cloneClues.length > 0 ? { clone: cloneClues } : {}),
        ...(quadrupleClues.length > 0 ? { quadruple: quadrupleClues } : {}),
        ...(minimumClues.length > 0 ? { minimum: minimumClues } : {}),
        ...(maximumClues.length > 0 ? { maximum: maximumClues } : {}),
        ...(xvClues.length > 0 ? { xv: xvClues } : {}),
        ...(littlekillersumClues.length > 0 ? { littlekillersum: littlekillersumClues } : {}),
        ...(sandwichsumClues.length > 0 ? { sandwichsum: sandwichsumClues } : {}),
        ...(betweenlineLines.length > 0 ? { betweenline: betweenlineLines } : {}),
        ...(negativeKinds.size > 0 ? { negative: [...negativeKinds] } : {}),
    };

    if (def.solution) {
        const cells = geometry.cells;
        if (cells.every((c) => def.solution?.[c] !== undefined)) {
            data.solution = cells.map((c) => String(def.solution?.[c]));
        } else {
            warnings.push("the solution is incomplete. The exporter omits it");
        }
    }

    return { data, warnings };
};

/** The inverse of the share-link decoding in `importFPuzzles`.
 *  It uses lz-string `compressToBase64` and puts the result in the same `?load=` query param. */
export const encodeFPuzzlesShareLink = (data: FPuzzlesExport): string =>
    `https://f-puzzles.com/?load=${compressToBase64(JSON.stringify(data))}`;

/** SudokuPad reads the same f-puzzles JSON payload with the same lz-string compression.
 *  It uses its own URL scheme (`sudokupad.app/fpuzzles<data>`).
 *  The payload goes directly after the path. It is not a `?load=` query param.
 *  The export does not go through f-puzzles.com.
 *  This is not verified against the live site: sudokupad.app is not on the network allowlist of this sandbox.
 *  Check it against a real SudokuPad load before you rely on it. */
export const encodeSudokuPadShareLink = (data: FPuzzlesExport): string =>
    `https://sudokupad.app/fpuzzles${compressToBase64(JSON.stringify(data))}`;
