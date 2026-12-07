/** Cell ids and edge ids of SudokuMaker, and the project cell ids. */

import type { CellId } from "@/engine/runtime/geometry.ts";

export const idToCell = (id: number, width: number): CellId => `r${Math.floor(id / width) + 1}c${(id % width) + 1}`;

export const cellToId = (cell: CellId, width: number): number | undefined => {
    const m = /^r(\d+)c(\d+)$/.exec(cell);
    if (!m) return undefined;
    return Number(m[2]) - 1 + (Number(m[1]) - 1) * width;
};

/** Edge ids address the gap between two orthogonally adjacent cells. Difference/Ratio/XV clues use them.
 *  Each row has a block of size 2*width.
 *  The low half [0,width) is the horizontal-neighbor (left/right) pair that ends at column `block+1`.
 *  The high half [width,2*width) is the vertical-neighbor (up/down) pair that starts at column `block-width`.
 *  This comes directly from the two forward formulas in the spec.
 *  It does not come from the prose description of the inverse in the spec, which seems to be inverted. */
export const edgeToCells = (edge: number, width: number, height: number): [CellId, CellId] | undefined => {
    if (!Number.isInteger(edge) || edge < 0) return undefined;
    const row = Math.floor(edge / (2 * width));
    const block = edge % (2 * width);
    if (block < width) {
        const col = block + 1;
        if (col < 1 || col >= width || row >= height) return undefined;
        return [idToCell(col - 1 + row * width, width), idToCell(col + row * width, width)];
    }
    const col = block - width;
    if (col < 0 || col >= width || row + 1 >= height) return undefined;
    return [idToCell(col + row * width, width), idToCell(col + (row + 1) * width, width)];
};

export const cellsToEdge = (a: CellId, b: CellId, width: number): number | undefined => {
    const ida = cellToId(a, width);
    const idb = cellToId(b, width);
    if (ida === undefined || idb === undefined) return undefined;
    const ra = Math.floor(ida / width);
    const ca = ida % width;
    const rb = Math.floor(idb / width);
    const cb = idb % width;
    if (ra === rb && Math.abs(ca - cb) === 1) {
        const col = Math.max(ca, cb);
        return col + ra * 2 * width;
    }
    if (ca === cb && Math.abs(ra - rb) === 1) {
        const row = Math.min(ra, rb);
        return ca + width + row * 2 * width;
    }
    return undefined;
};
