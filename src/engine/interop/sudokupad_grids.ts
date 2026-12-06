import type { CellId } from "@/engine/runtime/geometry.ts";
import { isRecord } from "./sudokupad_read.ts";
import { list, cellId, points } from "./sudokupad_helpers.ts";

// --- the grids ---------------------------------------------------------------

export interface Grid {
    id: string;
    row: number;
    col: number;
}

/** The 9x9 grids, found from the hidden "region" cages (they are the 3x3 boxes). */
export const findGrids = (cages: readonly unknown[]): Grid[] | Error => {
    const seen = new Map<string, Grid>();
    for (const cage of cages) {
        if (!isRecord(cage) || cage.type !== "region") continue;
        const pts = points(cage.cells);
        if (!pts || pts.length !== 9) return new Error("a region that is not 3x3 boxes is not supported");
        const r0 = Math.min(...pts.map((p) => p[0]));
        const c0 = Math.min(...pts.map((p) => p[1]));
        const box = pts.every((p) => p[0] - r0 < 3 && p[1] - c0 < 3);
        if (!box || (r0 % 10) % 3 !== 0 || (c0 % 10) % 3 !== 0)
            return new Error("only standard 3x3 boxes are supported");
        const gr = Math.floor(r0 / 10) * 10;
        const gc = Math.floor(c0 / 10) * 10;
        seen.set(`${gr},${gc}`, { id: "", row: gr, col: gc });
    }
    if (seen.size === 0) return new Error("no 9x9 grid found: the data has no box regions");
    const grids = [...seen.values()].sort((a, b) => a.row - b.row || a.col - b.col);
    grids.forEach((g, i) => (g.id = `g${i + 1}`));
    return grids;
};

/** A single puzzle: one square grid (up to 9x9) whose boxes are listed in a top-level "regions". */
export const singleGrid = (
    data: Record<string, unknown>,
): { size: number; offset: number; groups: CellId[][] } | Error => {
    const rows = list(data.cells).length;
    const cols = list(list(data.cells)[0]).length;
    if (rows !== cols || rows < 2) return new Error(`only square grids are supported (${rows}x${cols})`);
    // The sudoku fills the whole canvas, or it sits inside a ring of outside cells (clues, or digits to place).
    const regions = list(data.regions);
    const size = points(regions[0])?.length ?? rows;
    const offset = size === rows ? 0 : size === rows - 2 ? 1 : -1;
    if (offset < 0) return new Error("the regions are not all the same size as the grid");
    if (size < 2 || size > 9) return new Error(`only square grids from 2x2 to 9x9 are supported (${size}x${size})`);
    const seen = new Set<CellId>();
    const groups: CellId[][] = [];
    for (const region of regions) {
        const pts = points(region);
        if (
            !pts ||
            pts.length !== size ||
            pts.some(
                ([r, c]) =>
                    !Number.isInteger(r) ||
                    !Number.isInteger(c) ||
                    r < offset ||
                    c < offset ||
                    r >= offset + size ||
                    c >= offset + size,
            )
        )
            return new Error("the regions are not all the same size as the grid");
        const ids = pts.map(([r, c]) => cellId(r, c));
        if (ids.some((id) => seen.has(id))) return new Error("two regions share a cell");
        ids.forEach((id) => seen.add(id));
        groups.push(ids);
    }
    if (seen.size !== size * size) return new Error("the regions do not cover the grid");
    return { size, offset, groups };
};
