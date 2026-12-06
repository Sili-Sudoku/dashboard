/**
 * Drawings that the importer does not understand. A SudokuPad overlay or underlay is a box (a circle, a rounded or square
 * rectangle) with an optional fill, border and text. The importer cannot say what a drawing means, but it can still
 * draw it, so that the player sees the clue and checks the board against the stored solution.
 */

import type { VisualObject, VisualStyle } from "@/engine/runtime/puzzle.ts";

export type Drawing = {
    /** Position in grid units, as [row, column] of the drawing's centre. */
    at: readonly [number, number];
    width: number;
    height: number;
    rounded?: boolean;
    fill?: string;
    border?: string;
    /** The border width, in cells. */
    borderWidth?: number;
    text?: string;
    textColor?: string;
    /** The font size, in cells. */
    fontSize?: number;
    opacity?: number;
    /** Underlays are drawn below the digits and overlays above. */
    under: boolean;
};

/** The objects that draw one box. Nothing is drawn for an empty box that has no fill, border or text. */
export const drawingObjects = (d: Drawing): VisualObject[] => {
    const centre = { x: d.at[1], y: d.at[0] };
    const z = d.under ? 0 : 5;
    const style: VisualStyle = {
        ...(d.fill ? { fill: d.fill } : { fill: "none" }),
        ...(d.border ? { stroke: d.border, strokeWidth: d.borderWidth ?? 0.03 } : { stroke: "none" }),
        ...(d.opacity !== undefined ? { opacity: d.opacity } : {}),
        z,
    };
    const out: VisualObject[] = [];
    if (d.fill || d.border) {
        out.push(
            d.rounded && Math.abs(d.width - d.height) < 0.01
                ? { kind: "circle", at: centre, r: d.width / 2, style }
                : {
                      kind: "rect",
                      at: { x: centre.x - d.width / 2, y: centre.y - d.height / 2 },
                      w: d.width,
                      h: d.height,
                      style,
                  },
        );
    }
    if (d.text)
        out.push({
            kind: "text",
            at: centre,
            text: d.text,
            style: {
                fontSize: d.fontSize ?? Math.min(0.5, d.height * 0.8),
                z: z + 1,
                stroke: d.textColor ?? "#000000",
                ...(d.opacity !== undefined ? { opacity: d.opacity } : {}),
            },
        });
    return out;
};
