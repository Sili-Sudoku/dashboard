/** The pen layer of the player as shapes. */

import type { Point } from "@/engine/runtime/geometry.ts";
import { parsePointKey, parseSegmentKey, type PenState } from "@/engine/runtime/pen.ts";
import type { Shape, ResolvedStyle } from "@/components/board/scene_types.ts";

const PEN_STYLE: ResolvedStyle = {
    stroke: "var(--pen)",
    fill: "none",
    strokeWidth: 5,
    dashed: false,
    opacity: 0.85,
    z: 0,
};

/** The pen layer as shapes: a line piece for each segment, a crossed pair for X, a ring for O. */
export const penShapes = (pen: PenState, origin: Point, cellSize: number): Shape[] => {
    const at = (p: { x: number; y: number }): Point => ({
        x: origin.x + (p.x * cellSize) / 2,
        y: origin.y + (p.y * cellSize) / 2,
    });
    const shapes: Shape[] = pen.segments.map((key) => {
        const [a, b] = parseSegmentKey(key);
        return { kind: "polyline", points: [at(a), at(b)], style: PEN_STYLE, rounded: true };
    });
    for (const [key, mark] of Object.entries(pen.marks)) {
        const point = parsePointKey(key);
        const c = at(point);
        // On the centre of a cell, a mark is big enough to ring the digit and stay inside the cell
        // (the width of the stroke included). On an edge or corner it sits between cells, so it is smaller.
        const centred = point.x % 2 !== 0 && point.y % 2 !== 0;
        const reach = cellSize * (centred ? 0.38 : 0.22);
        if (mark === "o") {
            shapes.push({ kind: "circle", cx: c.x, cy: c.y, r: reach, style: PEN_STYLE });
            continue;
        }
        shapes.push(
            {
                kind: "polyline",
                points: [
                    { x: c.x - reach, y: c.y - reach },
                    { x: c.x + reach, y: c.y + reach },
                ],
                style: PEN_STYLE,
                rounded: true,
            },
            {
                kind: "polyline",
                points: [
                    { x: c.x - reach, y: c.y + reach },
                    { x: c.x + reach, y: c.y - reach },
                ],
                style: PEN_STYLE,
                rounded: true,
            },
        );
    }
    return shapes;
};
