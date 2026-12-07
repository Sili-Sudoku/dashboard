/** Cell ids of a grid, the region kind of a selector, and the steps between neighbours. */

import type { CellId, Direction } from "@/engine/runtime/geometry_types.ts";

/** "row" | "col" | "box" for a selector such as `row:3` or, in a composite geometry, `g2/box:4`. */
export const regionKind = (selector: string): string =>
    selector.slice(selector.lastIndexOf("/") + 1).split(":")[0] ?? "";

export const GridCellId = (row: number, col: number): CellId => `r${row + 1}c${col + 1}`;

const CELL_RE = /^r(\d+)c(\d+)$/;

export const parseGridCellId = (cell: CellId): { row: number; col: number } | undefined => {
    const m = CELL_RE.exec(cell);
    if (!m) return undefined;
    return { row: Number(m[1]) - 1, col: Number(m[2]) - 1 };
};

export const DIR_DELTA: Record<Direction, { dr: number; dc: number }> = {
    up: { dr: -1, dc: 0 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    right: { dr: 0, dc: 1 },
};
