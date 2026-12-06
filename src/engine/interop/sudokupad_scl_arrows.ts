import type { CellId } from "@/engine/runtime/geometry.ts";
import { isRecord } from "./sudokupad_read.ts";
import { type Pt, list, cellId, points, V, SUM } from "./sudokupad_helpers.ts";
import { expandPolyline, Skip } from "./sudokupad_linegeom.ts";
import type { Ctx7 } from "./sudokupad_scl_context.ts";

/** Stage 7b of the SCL import: arrows, and the bulbs that start them. */
export const readArrows = (c: Ctx7) => {
    const { data, warn, inGrid, cellAtPoint, objects, rule, bulbs, outsideArrows, usedArrows, pendingArrows } = c;
    // Arrows: the circle at the start of the shaft is the bulb.
    const arrowShafts: CellId[][] = [];
    const cellArrows: { cell: CellId; way: [number, number] }[] = []; // small arrows inside a cell
    const arrowLines: CellId[][] = []; // the bulb and the shaft
    for (const a of list(data.arrows).filter(isRecord)) {
        const pts = points(a.wayPoints);
        if (!pts || pts.length < 2) {
            warn("an arrow without a shaft was left out");
            continue;
        }
        const arrowKey = `${Math.floor(pts[0][0])},${Math.floor(pts[0][1])}`;
        if (usedArrows.has(arrowKey)) continue;
        let best: Pt | undefined;
        let bestD = Infinity;
        for (const b of bulbs) {
            const c = points([b.center])?.[0];
            if (!c) continue;
            const d = Math.hypot(c[0] - pts[0][0], c[1] - pts[0][1]);
            if (d < bestD) [best, bestD] = [c, d];
        }
        if (!best || bestD > 0.6) {
            // Outside the grid, in a diagonal: it may belong to an outside clue, which is read further down.
            const [from, to] = [pts[0], pts[pts.length - 1]];
            const [dy, dx] = [to[0] - from[0], to[1] - from[1]];
            const reach = Math.max(Math.abs(dy), Math.abs(dx));
            if (outsideArrows.has(arrowKey)) pendingArrows.add(arrowKey);
            // The epsilon: an arrow drawn from 0.2 to 0.8 has a reach of 0.6000000000000001 in floating point.
            else if (reach > 0 && reach < 0.6 + 1e-9 && inGrid(Math.floor(from[0]), Math.floor(from[1])))
                // A small arrow inside a cell, pointing along a row, a column or a diagonal.
                cellArrows.push({
                    cell: cellAtPoint(from[0], from[1]),
                    way: [Math.round(dy / reach), Math.round(dx / reach)],
                });
            else warn(`an arrow at ${pts[0].join(",")} has no circle`);
            continue;
        }
        try {
            const cells = expandPolyline([best, ...pts.slice(1)], inGrid).slice(1);
            if (cells.length === 0) throw new Skip("no cells");
            const bulb = cellAtPoint(best[0], best[1]);
            const shaft = cells.map(([r, c]) => cellId(r, c));
            rule("Arrow", ["==", SUM(shaft), V(bulb)]);
            arrowShafts.push(shaft);
            arrowLines.push([bulb, ...shaft]);
            objects.push({
                kind: "line",
                points: [best, ...pts.slice(1)].map((p) => ({ x: p[1], y: p[0] })),
                arrow: true,
                trim: { start: 0.4, end: 0.3 },
                style: { stroke: "#aaaaaa", strokeWidth: 0.05, z: 1 },
            });
        } catch (err) {
            if (!(err instanceof Skip)) throw err;
            warn(`an arrow at ${pts[0].join(",")} was left out: ${err.message}`);
        }
    }
    for (const b of bulbs) {
        const c = points([b.center])?.[0];
        if (c)
            objects.push({
                kind: "circle",
                at: cellAtPoint(c[0], c[1]),
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
    }
    return { arrowShafts, cellArrows, arrowLines };
};
