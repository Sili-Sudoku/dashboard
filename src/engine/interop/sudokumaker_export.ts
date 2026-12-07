/** Export to SudokuMaker: the puzzle definition becomes the JSON data of the format. */

import { GridGeometry, type CellId } from "@/engine/runtime/geometry.ts";
import { isDefinitionRef, type ConstraintSpec, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import type {
    ExportResult,
    SudokuMakerCell,
    SudokuMakerConstraint,
    SudokuMakerPuzzle,
} from "@/engine/interop/sudokumaker_types.ts";
import { FORMAT_VERSION } from "@/engine/interop/sudokumaker_types.ts";
import { cellToId, cellsToEdge } from "@/engine/interop/sudokumaker_ids.ts";

/** The constraints that the exporter collects, one list for each SudokuMaker constraint type. */
interface Collected {
    odd: number[];
    even: number[];
    difference: { edge: number; value?: number }[];
    ratio: { edge: number; value?: number }[];
    thermometers: number[][];
    cages: { cells: number[]; value?: number }[];
    bulbsWithArrows: { bulbCells: number[]; arrows: number[][] }[];
}

const exportIds = (cellIds: readonly CellId[], width: number): number[] | undefined => {
    const out: number[] = [];
    for (const c of cellIds) {
        const id = cellToId(c, width);
        if (id === undefined) return undefined;
        out.push(id);
    }
    return out;
};

/** The region number of each cell: the jigsaw regions that an import made, or else the boxes. */
const regionNumbers = (def: PuzzleDefinition, geometry: GridGeometry): Map<CellId, number> => {
    const regionOf = new Map<CellId, number>();
    const jigsawEntries = Object.entries(def.regions ?? {}).filter(([name]) => name.startsWith("fbox:"));
    let includesBoxes = true;
    if (jigsawEntries.length > 0) {
        for (const [name, cells] of jigsawEntries) {
            const region = Number(name.slice("fbox:".length));
            for (const cell of cells) regionOf.set(cell, region);
        }
    } else {
        const sudokuSpec = def.constraints.find((s) => isDefinitionRef(s) && s.use === "sudoku");
        includesBoxes = !(sudokuSpec && isDefinitionRef(sudokuSpec) && sudokuSpec.boxes === false);
        if (includesBoxes) {
            const boxesAcross = Math.ceil(geometry.width / geometry.boxWidth);
            const boxesDown = Math.ceil(geometry.height / geometry.boxHeight);
            for (let i = 0; i < boxesAcross * boxesDown; i++) {
                for (const cell of geometry.resolveRegion(`box:${i}`) ?? []) regionOf.set(cell, i);
            }
        }
    }
    return regionOf;
};

/** Sorts one constraint of the puzzle into the lists. What SudokuMaker cannot hold is a warning. */
const collect = (spec: ConstraintSpec, width: number, into: Collected, warnings: string[]): void => {
    const { odd, even, difference, ratio, thermometers, cages, bulbsWithArrows } = into;
    if (!isDefinitionRef(spec)) {
        warnings.push("SudokuMaker export cannot represent a hand-written primitive constraint. The exporter drops it");
        return;
    }
    const { use, ...params } = spec;
    if (use === "sudoku") return; // the Givens/Regions constraints above handle it

    if (use === "killer") {
        const ids = exportIds(params.cells as CellId[], width);
        if (!ids) {
            warnings.push("the exporter skipped a killer cage with a non-grid cell id");
            return;
        }
        cages.push({ cells: ids, ...(typeof params.sum === "number" ? { value: params.sum } : {}) });
    } else if (use === "thermometer") {
        const ids = exportIds(params.cells as CellId[], width);
        if (!ids) {
            warnings.push("the exporter skipped a thermometer with a non-grid cell id");
            return;
        }
        thermometers.push(ids);
    } else if (use === "arrow") {
        const bulbRaw = params.bulb;
        const bulbCells = Array.isArray(bulbRaw) ? (bulbRaw as CellId[]) : typeof bulbRaw === "string" ? [bulbRaw] : [];
        const bulbIds = exportIds(bulbCells, width);
        const shaftIds = exportIds(params.cells as CellId[], width);
        if (!bulbIds || !shaftIds) {
            warnings.push("the exporter skipped an arrow with a non-grid cell id");
            return;
        }
        bulbsWithArrows.push({ bulbCells: bulbIds, arrows: [[...bulbIds, ...shaftIds]] });
    } else if (use === "kropkiDifference" || use === "kropkiRatio") {
        const pair = params.cells as CellId[];
        const edge = Array.isArray(pair) && pair.length === 2 ? cellsToEdge(pair[0], pair[1], width) : undefined;
        if (edge === undefined) {
            warnings.push(`the exporter skipped a ${use} with cells that are not orthogonally adjacent grid cells`);
            return;
        }
        const clue = { edge, ...(typeof params.value === "number" ? { value: params.value } : {}) };
        (use === "kropkiDifference" ? difference : ratio).push(clue);
    } else if (use === "odd" || use === "even") {
        const raw =
            typeof params.cell === "string"
                ? params.cell
                : Array.isArray(params.cells)
                  ? (params.cells as unknown[])[0]
                  : undefined;
        const id = typeof raw === "string" ? cellToId(raw, width) : undefined;
        if (id === undefined) {
            warnings.push(`the exporter skipped a ${use} marker with a non-grid cell id`);
            return;
        }
        (use === "odd" ? odd : even).push(id);
    } else {
        warnings.push(
            `SudokuMaker export cannot represent the constraint that uses definition "${use}". The exporter drops it`,
        );
    }
};

export const exportSudokuMaker = (def: PuzzleDefinition): ExportResult | Error => {
    if (def.geometry.type !== "grid") return new Error("SudokuMaker export supports only grid geometries");
    const { width, height } = def.geometry;

    const domain = [...def.domain.values].sort((a, b) => a - b);
    const minDigit = domain[0];
    const maxDigit = domain[domain.length - 1];
    const contiguous = domain.length === maxDigit - minDigit + 1 && domain.every((v, i) => v === minDigit + i);
    if (!contiguous) {
        return new Error("SudokuMaker export needs a contiguous integer domain (minDigit..maxDigit)");
    }

    const warnings: string[] = [];
    const geometry = new GridGeometry(def.geometry);

    const regionOf = regionNumbers(def, geometry);

    const cells: SudokuMakerCell[] = geometry.cells.map((cell) => {
        const given = def.givens?.[cell];
        return given !== undefined ? { given: true, value: given } : {};
    });

    const constraints: SudokuMakerConstraint[] = [{ type: 0 }];
    if (regionOf.size > 0) {
        const regions = geometry.cells.map((c) => regionOf.get(c) ?? -1);
        constraints.push({ type: 1, regions });
    }

    const into: Collected = {
        odd: [],
        even: [],
        difference: [],
        ratio: [],
        thermometers: [],
        cages: [],
        bulbsWithArrows: [],
    };
    for (const spec of def.constraints) collect(spec, width, into, warnings);
    const { odd, even, difference, ratio, thermometers, cages, bulbsWithArrows } = into;

    if (odd.length > 0) constraints.push({ type: 101, cells: odd });
    if (even.length > 0) constraints.push({ type: 100, cells: even });
    if (difference.length > 0) constraints.push({ type: 200, clues: difference });
    if (ratio.length > 0) constraints.push({ type: 201, clues: ratio });
    if (thermometers.length > 0) constraints.push({ type: 300, thermometers });
    if (cages.length > 0) constraints.push({ type: 301, cages });
    if (bulbsWithArrows.length > 0) constraints.push({ type: 408, bulbsWithArrows });

    const isClassic = width === height && minDigit === 1 && maxDigit === width;
    const puzzle: SudokuMakerPuzzle = {
        name: def.metadata.title,
        ...(def.metadata.author ? { author: def.metadata.author } : {}),
        ...(def.metadata.description ? { comment: def.metadata.description } : {}),
        ...(isClassic ? (width !== 9 ? { size: width } : {}) : { type: "custom", width, height, minDigit, maxDigit }),
        cells,
        constraints,
    };

    return { data: { formatVersion: FORMAT_VERSION, puzzle }, warnings };
};
