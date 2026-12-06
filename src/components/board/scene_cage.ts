/** The outline and label anchor of a cage. */

import type { CellId, Geometry, Point } from "@/engine/runtime/geometry.ts";

const INSET = 0.08;

/**
 * The dashed outline of a set of cells: one inset segment for each cell edge that faces a cell *outside* the set.
 * Segments run corner to corner, so neighbors meet exactly (no overshoot, no gap). It works for any geometry that
 * reports cell corners.
 *
 * Every boundary edge is walked clockwise (interior on its right), so the next edge at a vertex is the one that
 * starts there. A corner point sits INSET along the inward normals of both edges that meet at it (a mitre).
 * For the right angles of a grid, that is the true inset corner, convex or concave.
 */
export const cageOutline = (cells: readonly CellId[], geometry: Geometry): [Point, Point][] => {
    const set = new Set(cells);
    const edges: { a: Point; b: Point }[] = [];

    for (const cell of cells) {
        const tl = geometry.anchor(cell, "tl");
        const tr = geometry.anchor(cell, "tr");
        const bl = geometry.anchor(cell, "bl");
        const br = geometry.anchor(cell, "br");

        const outside = (dir: "up" | "down" | "left" | "right"): boolean => {
            const next = geometry.step(cell, dir);
            return !next || !set.has(next);
        };

        if (outside("up")) edges.push({ a: tl, b: tr });
        if (outside("right")) edges.push({ a: tr, b: br });
        if (outside("down")) edges.push({ a: br, b: bl });
        if (outside("left")) edges.push({ a: bl, b: tl });
    }

    const key = (p: Point): string => `${p.x.toFixed(4)},${p.y.toFixed(4)}`;
    const startingAt = new Map<string, number[]>();
    edges.forEach((e, i) => {
        const k = key(e.a);
        startingAt.set(k, [...(startingAt.get(k) ?? []), i]);
    });

    const direction = (e: { a: Point; b: Point }): Point => {
        const len = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) || 1;
        return { x: (e.b.x - e.a.x) / len, y: (e.b.y - e.a.y) / len };
    };
    // The interior is on the right of travel. In screen coordinates (y down) that is (-dy, dx).
    const normal = (e: { a: Point; b: Point }): Point => {
        const d = direction(e);
        return { x: -d.y, y: d.x };
    };

    // The edge that continues `edge` at its end. Where two outlines pinch at one vertex
    // (cells that touch only diagonally), prefer to turn toward the interior.
    // This keeps the corner of each cell separate.
    const nextOf = (edge: { a: Point; b: Point }): { a: Point; b: Point } | undefined => {
        const d = direction(edge);
        const turn = (e: { a: Point; b: Point }): number => {
            const o = direction(e);
            return d.x * o.y - d.y * o.x; // > 0: turns right on screen
        };
        const candidates = (startingAt.get(key(edge.b)) ?? []).map((i) => edges[i]);
        return candidates.sort((x, y) => turn(y) - turn(x))[0];
    };

    const corner = (vertex: Point, n1: Point, n2: Point): Point => {
        const straight = Math.abs(n1.x - n2.x) < 1e-9 && Math.abs(n1.y - n2.y) < 1e-9;
        return straight
            ? { x: vertex.x + n1.x * INSET, y: vertex.y + n1.y * INSET }
            : { x: vertex.x + (n1.x + n2.x) * INSET, y: vertex.y + (n1.y + n2.y) * INSET };
    };

    const previousOf = new Map<{ a: Point; b: Point }, { a: Point; b: Point }>();
    for (const e of edges) {
        const next = nextOf(e);
        if (next) previousOf.set(next, e);
    }

    return edges.map((e) => {
        const next = nextOf(e);
        const prev = previousOf.get(e);
        const n = normal(e);
        return [corner(e.a, prev ? normal(prev) : n, n), corner(e.b, n, next ? normal(next) : n)] as [Point, Point];
    });
};

export const cageLabelAnchor = (cells: readonly CellId[], geometry: Geometry): Point | undefined => {
    let best: { cell: CellId; p: Point } | undefined;
    for (const cell of cells) {
        const p = geometry.anchor(cell, "tl");
        if (!best || p.y < best.p.y || (p.y === best.p.y && p.x < best.p.x)) best = { cell, p };
    }
    return best ? { x: best.p.x + INSET + 0.02, y: best.p.y + INSET + 0.18 } : undefined;
};
