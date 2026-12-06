/** The thick and thin lines of the grid, with the absent cells taken out. */

import type { BoardLine, CellId, Geometry, Point } from "@/engine/runtime/geometry.ts";
import { scalePoint } from "@/components/board/scene_style.ts";

/** Major (region boundary) lines draw heavier than plain cell dividers. They come last,
 *  so a thin divider that meets one never paints over it (the array is draw order). */
export const gridLines = (
    geometry: Geometry,
    cellSize: number,
    absent?: ReadonlySet<CellId>,
): { points: Point[]; weight: number }[] =>
    (absent && absent.size > 0 ? withoutAbsent(geometry, absent) : geometry.boardLines())
        .map((l) => ({
            points: l.points.map((p) => scalePoint(p, cellSize)),
            weight: l.major ? 3 : 1,
        }))
        .sort((a, b) => a.weight - b.weight);

/**
 * The board's lines with the absent cells taken out. An edge is drawn only if a present cell is on one
 * side of it. The edge is a heavy outline wherever the board now ends. The code works edge by edge
 * (every geometry's lines here are axis-aligned). Then it joins runs back into long lines.
 */
const withoutAbsent = (geometry: Geometry, absent: ReadonlySet<CellId>): readonly BoardLine[] => {
    const cellAt = new Map<string, CellId>();
    for (const cell of geometry.cells) {
        const c = geometry.center(cell);
        cellAt.set(`${Math.floor(c.x)},${Math.floor(c.y)}`, cell);
    }
    const present = (x: number, y: number) => {
        const cell = cellAt.get(`${x},${y}`);
        return cell !== undefined && !absent.has(cell);
    };
    const kept = new Map<string, { horizontal: boolean; fixed: number; at: number; major: boolean }>();
    const other: BoardLine[] = [];
    for (const line of geometry.boardLines()) {
        const [a, b] = line.points;
        if (!a || !b || line.points.length !== 2 || (a.x !== b.x && a.y !== b.y)) {
            other.push(line);
            continue;
        }
        const horizontal = a.y === b.y;
        const fixed = horizontal ? a.y : a.x;
        const [from, to] = horizontal
            ? [Math.min(a.x, b.x), Math.max(a.x, b.x)]
            : [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        for (let at = from; at < to; at++) {
            // the two cells on each side of this unit edge
            const before = horizontal ? present(at, fixed - 1) : present(fixed - 1, at);
            const after = horizontal ? present(at, fixed) : present(fixed, at);
            if (!before && !after) continue;
            const major = line.major || before !== after;
            const key = `${horizontal}:${fixed}:${at}`;
            kept.set(key, { horizontal, fixed, at, major: (kept.get(key)?.major ?? false) || major });
        }
    }
    const runs = new Map<string, { horizontal: boolean; fixed: number; major: boolean; at: number[] }>();
    for (const e of kept.values()) {
        const key = `${e.horizontal}:${e.fixed}:${e.major}`;
        const run = runs.get(key) ?? { horizontal: e.horizontal, fixed: e.fixed, major: e.major, at: [] };
        run.at.push(e.at);
        runs.set(key, run);
    }
    const lines: BoardLine[] = [...other];
    for (const { horizontal, fixed, major, at } of runs.values()) {
        at.sort((x, y) => x - y);
        let start = at[0];
        at.forEach((last, i) => {
            if (at[i + 1] === last + 1) return;
            lines.push({
                points: horizontal
                    ? [
                          { x: start, y: fixed },
                          { x: last + 1, y: fixed },
                      ]
                    : [
                          { x: fixed, y: start },
                          { x: fixed, y: last + 1 },
                      ],
                major,
            });
            start = at[i + 1];
        });
    }
    return lines;
};
