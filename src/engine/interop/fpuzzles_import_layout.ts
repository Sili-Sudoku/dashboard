/** The grid layout of an f-puzzles import: the boxes, the jigsaw regions and the diagonals. */

import { type CellId, type GridGeometrySpec } from "@/engine/runtime/geometry.ts";
import { findRectangularBoxes } from "@/engine/interop/shared.ts";
import { isDefinitionRef, type ConstraintSpec } from "@/engine/runtime/puzzle.ts";
import { type FPuzzlesCell, range } from "@/engine/interop/fpuzzles_format.ts";

/** The box shape that f-puzzles uses when a puzzle does not set its regions: as square as the size allows, and wider
 *  than tall (9 is 3x3, 6 is 3 wide and 2 tall, 8 is 4x2). A size with no such shape (a prime) has none. */
const defaultBoxShape = (size: number): { boxWidth: number; boxHeight: number } | undefined => {
    let boxHeight = Math.floor(Math.sqrt(size));
    while (boxHeight >= 2 && size % boxHeight !== 0) boxHeight--;
    return boxHeight >= 2 ? { boxWidth: size / boxHeight, boxHeight } : undefined;
};

export interface Layout {
    geometry: GridGeometrySpec;
    regions: Record<string, readonly CellId[]> | undefined;
    sudokuRef: ConstraintSpec;
}

/** Work out the boxes and the extra regions from the region numbers of the cells and the diagonal flags. */
export const readLayout = (
    src: Record<string, unknown>,
    size: number,
    grid: FPuzzlesCell[][],
    byRegion: Map<number, CellId[]>,
    everyCellHasRegion: boolean,
    warnings: string[],
): Layout => {
    let allHaveRegion = everyCellHasRegion;
    let geometry: GridGeometrySpec = { type: "grid", width: size, height: size };
    let regions: Record<string, readonly CellId[]> | undefined;
    let sudokuRef: ConstraintSpec;

    // A cell without a "region" belongs to the default box of its position, and only a cell that moved to another
    // region carries a number. (Checked on real puzzles: filling in the default boxes gives regions of exactly `size`
    // cells, as drawn.) The fill is used only if it gives such a partition. Otherwise the cases below apply.
    const boxShape = allHaveRegion ? undefined : defaultBoxShape(size);
    if (boxShape) {
        const across = size / boxShape.boxWidth;
        const filled = new Map<number, CellId[]>();
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const fc = grid[r][c];
                const index =
                    fc && typeof fc.region === "number" && Number.isInteger(fc.region)
                        ? fc.region
                        : Math.floor(r / boxShape.boxHeight) * across + Math.floor(c / boxShape.boxWidth);
                filled.set(index, [...(filled.get(index) ?? []), `r${r + 1}c${c + 1}`]);
            }
        }
        if ([...filled.values()].every((cells) => cells.length === size)) {
            byRegion.clear();
            for (const [index, cells] of filled) byRegion.set(index, cells);
            allHaveRegion = true;
        }
    }

    if (!allHaveRegion) {
        // f-puzzles omits the per-cell "region" for puzzles that use the default box shape.
        // A real exported classic-sudoku-shaped puzzle had no region data, but it still has standard boxes.
        // So when the grid size is a perfect square, use the own sqrt-based box size of the geometry.
        // Do not disable boxes outright.
        // For a size that is not a square (e.g. 6), that default is one box that covers the whole grid
        // (see defaultBox in geometry.ts). That makes `allDifferent` impossible to satisfy.
        // So boxes stay disabled there.
        const root = Math.sqrt(size);
        if (Number.isInteger(root)) {
            warnings.push(
                "not every cell has a region. The importer uses the default grid " +
                    `${root}x${root} box size. This is correct for a puzzle with standard boxes. ` +
                    "It is wrong if the source uses custom boxes or no boxes and does not say so",
            );
            sudokuRef = { use: "sudoku" };
        } else {
            warnings.push("not every cell has a region. The importer omits the box/region all-different constraint");
            sudokuRef = { use: "sudoku", boxes: false };
        }
    } else {
        const actualGroups = [...byRegion.values()];
        const rect = findRectangularBoxes(size, actualGroups);
        if (rect) {
            geometry = { type: "grid", width: size, height: size, boxWidth: rect.boxWidth, boxHeight: rect.boxHeight };
            sudokuRef = { use: "sudoku" };
        } else {
            const named: Record<string, readonly CellId[]> = {};
            for (const [region, cells] of byRegion) named[`fbox:${region}`] = cells;
            regions = named;
            warnings.push(
                "regions are not a uniform rectangular tiling (jigsaw sudoku). The box constraint is correct. " +
                    "The renderer always draws rectangular box lines from the grid size. " +
                    "The drawn grid lines do not match these regions yet",
            );
            sudokuRef = { use: "sudoku", boxes: false, extraRegions: Object.keys(named).sort() };
        }
    }

    // Diagonals use the generic named-region + extraRegions mechanism that `sudoku.ts` already exposes.
    // They need no new definition. Build the cell list and pass it on the same way as jigsaw regions.
    const diagonalFlags: { key: "diagonal+" | "diagonal-"; name: string; cells: () => CellId[] }[] = [
        { key: "diagonal+", name: "diagonal:bltr", cells: () => range(size).map((i) => `r${size - i}c${i + 1}`) },
        { key: "diagonal-", name: "diagonal:tlbr", cells: () => range(size).map((i) => `r${i + 1}c${i + 1}`) },
    ];
    const extraDiagonalNames: string[] = [];
    for (const d of diagonalFlags) {
        if (src[d.key]) {
            regions = { ...(regions ?? {}), [d.name]: d.cells() };
            extraDiagonalNames.push(d.name);
        }
    }
    if (extraDiagonalNames.length > 0 && isDefinitionRef(sudokuRef)) {
        const existingExtra = Array.isArray(sudokuRef.extraRegions) ? (sudokuRef.extraRegions as string[]) : [];
        sudokuRef = { ...sudokuRef, extraRegions: [...existingExtra, ...extraDiagonalNames] };
    }

    return { geometry, regions, sudokuRef };
};
