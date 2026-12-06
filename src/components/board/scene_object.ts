/** Turn one visual object into shapes. */

import type { Geometry, Point } from "@/engine/runtime/geometry.ts";
import type { VisualObject } from "@/engine/runtime/puzzle.ts";
import type { Shape } from "@/components/board/scene_types.ts";
import { cageOutline, cageLabelAnchor } from "@/components/board/scene_cage.ts";
import { resolveStyle, resolvePointRef, scalePoint, scaleStyle } from "@/components/board/scene_style.ts";

/** The pixel box around a set of shapes, for fitting a picture to the whole object. */
const extentOf = (shapes: readonly Shape[]): { x: number; y: number; w: number; h: number } | undefined => {
    const xs: number[] = [];
    const ys: number[] = [];
    const add = (x: number, y: number): void => {
        xs.push(x);
        ys.push(y);
    };
    for (const s of shapes) {
        if (s.kind === "polyline" || s.kind === "polygon") s.points.forEach((p) => add(p.x, p.y));
        else if (s.kind === "rect") {
            add(s.x, s.y);
            add(s.x + s.w, s.y + s.h);
        } else if (s.kind === "circle") {
            add(s.cx - s.r, s.cy - s.r);
            add(s.cx + s.r, s.cy + s.r);
        }
    }
    if (xs.length === 0) return undefined;
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** Turn one generic visual object into 1..n absolute-pixel shapes. */
export const describeObject = (obj: VisualObject, geometry: Geometry, cellSize: number): Shape[] => {
    const shapes = shapesOf(obj, geometry, cellSize);
    // Every shape of one object shares one style record. A picture is fitted across all of them.
    const style = shapes[0]?.style;
    if (style?.image) style.bounds = extentOf(shapes);
    return shapes;
};

const shapesOf = (obj: VisualObject, geometry: Geometry, cellSize: number): Shape[] => {
    const style = scaleStyle(resolveStyle(obj.style), cellSize);

    switch (obj.kind) {
        case "path": {
            const points = obj.cells.map((c) => scalePoint(geometry.center(c), cellSize));
            return [{ kind: "polyline", points, style, rounded: true }];
        }
        case "line": {
            const pts = trimPolyline(
                obj.points.map((r) => scalePoint(resolvePointRef(r, geometry), cellSize)),
                (obj.trim?.start ?? 0) * cellSize,
                (obj.trim?.end ?? 0) * cellSize,
            );
            // Round ends, like every other line (a path, a pen stroke). A square end looks wrong beside them.
            const shapes: Shape[] = [{ kind: "polyline", points: pts, style, rounded: true }];
            if (obj.arrow && pts.length >= 2) {
                const tip = pts[pts.length - 1];
                const prev = pts[pts.length - 2];
                shapes.push({
                    kind: "arrowhead",
                    at: tip,
                    angle: Math.atan2(tip.y - prev.y, tip.x - prev.x),
                    size: cellSize * 0.22,
                    style,
                });
            }
            return shapes;
        }
        case "polygon": {
            const points = obj.points.map((r) => scalePoint(resolvePointRef(r, geometry), cellSize));
            return [{ kind: "polygon", points, style }];
        }
        case "circle": {
            const c = scalePoint(resolvePointRef(obj.at, geometry), cellSize);
            return [{ kind: "circle", cx: c.x, cy: c.y, r: obj.r * cellSize, style }];
        }
        case "rect": {
            const p = scalePoint(resolvePointRef(obj.at, geometry), cellSize);
            return [{ kind: "rect", x: p.x, y: p.y, w: obj.w * cellSize, h: obj.h * cellSize, style }];
        }
        case "text": {
            const p = scalePoint(resolvePointRef(obj.at, geometry), cellSize);
            const fontSize = (obj.style?.fontSize ?? 0.3) * cellSize;
            return [{ kind: "text", x: p.x, y: p.y, text: obj.text, fontSize, bold: obj.style?.bold ?? false, style }];
        }
        case "region": {
            return obj.cells.map((cell) => {
                const p = scalePoint(geometry.anchor(cell, "tl"), cellSize);
                return { kind: "rect", x: p.x, y: p.y, w: cellSize, h: cellSize, style };
            });
        }
        case "cage": {
            const segments = cageOutline(obj.cells, geometry).map(
                ([a, z]) => [scalePoint(a, cellSize), scalePoint(z, cellSize)] as [Point, Point],
            );
            const anchor = cageLabelAnchor(obj.cells, geometry);
            return [
                {
                    kind: "cage",
                    segments,
                    label:
                        obj.label && anchor
                            ? { x: anchor.x * cellSize, y: anchor.y * cellSize, text: obj.label }
                            : undefined,
                    style,
                },
            ];
        }
    }
};

/** Cuts `start` off the front and `end` off the back of a polyline, measured along it.
 *  Leaves it whole if there is not enough line to cut (so a short line never vanishes). */
const trimPolyline = (points: Point[], start: number, end: number): Point[] => {
    if (points.length < 2 || (start <= 0 && end <= 0)) return points;
    const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
    const total = lengths.reduce((a, b) => a + b, 0);
    if (total <= start + end) return points;

    const pointAt = (distance: number): { point: Point; segment: number } => {
        let remaining = distance;
        for (let i = 0; i < lengths.length; i++) {
            if (remaining <= lengths[i] || i === lengths.length - 1) {
                const t = lengths[i] === 0 ? 0 : Math.min(remaining / lengths[i], 1);
                const a = points[i];
                const b = points[i + 1];
                return { point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, segment: i };
            }
            remaining -= lengths[i];
        }
        return { point: points[points.length - 1], segment: lengths.length - 1 };
    };

    const from = pointAt(start);
    const to = pointAt(total - end);
    return [from.point, ...points.slice(from.segment + 1, to.segment + 1), to.point];
};
