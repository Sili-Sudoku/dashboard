/** Styles and points: resolve, scale and mark a shape. */

import type { Geometry, Point } from "@/engine/runtime/geometry.ts";
import type { PointRef, VisualStyle } from "@/engine/runtime/puzzle.ts";
import type { Shape, ResolvedStyle } from "@/components/board/scene_types.ts";

/** Recolors a shape to the same red used elsewhere for "this breaks a rule"
 *  (--violated-line). The stroke is always red. The fill is red too, unless it was already "none"
 *  (a filled shape, like the bulb of a thermometer, must still read as filled). */
export const markInvalid = (shape: Shape): Shape => ({
    ...shape,
    style: {
        ...shape.style,
        stroke: "var(--violated-line)",
        fill: shape.style.fill === "none" ? "none" : "var(--violated-line)",
        image: undefined, // a rule break reads as red, not as a picture
    },
});

export const resolveStyle = (style: VisualStyle | undefined, fallback: Partial<ResolvedStyle> = {}): ResolvedStyle => ({
    stroke: style?.stroke ?? fallback.stroke ?? "var(--ink)",
    fill: style?.fill ?? fallback.fill ?? "none",
    strokeWidth: style?.strokeWidth ?? fallback.strokeWidth ?? 0.06,
    dashed: style?.dashed ?? fallback.dashed ?? false,
    opacity: style?.opacity ?? fallback.opacity ?? 1,
    z: style?.z ?? fallback.z ?? 0,
    ...(style?.pattern ? { pattern: style.pattern } : {}),
    ...(style?.image ? { image: style.image } : {}),
});

export const resolvePointRef = (ref: PointRef, geometry: Geometry): Point => {
    if (typeof ref === "string") return geometry.center(ref);
    if ("cell" in ref) return geometry.anchor(ref.cell, ref.corner);
    return { x: ref.x, y: ref.y };
};

export const scalePoint = (p: Point, cellSize: number): Point => ({ x: p.x * cellSize, y: p.y * cellSize });

export const scaleStyle = (style: ResolvedStyle, cellSize: number): ResolvedStyle => ({
    ...style,
    strokeWidth: style.strokeWidth * cellSize,
    ...(style.pattern || style.image ? { unit: cellSize } : {}),
});
