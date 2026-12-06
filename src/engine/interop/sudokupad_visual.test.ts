import { describe, expect, it } from "vitest";
import { drawingObjects } from "@/engine/interop/sudokupad_visual.ts";

describe("drawingObjects", () => {
    it("draws a round box as a circle and its text on top", () => {
        const out = drawingObjects({
            at: [1.5, 2.5],
            width: 0.5,
            height: 0.5,
            rounded: true,
            fill: "#ffffff",
            border: "#000000",
            text: "7",
            under: false,
        });
        expect(out.map((o) => o.kind)).toEqual(["circle", "text"]);
        expect(out[0]).toMatchObject({ at: { x: 2.5, y: 1.5 }, r: 0.25 });
    });

    it("draws a square box as a rectangle from its top-left corner", () => {
        const [rect] = drawingObjects({ at: [1, 1], width: 1, height: 0.5, fill: "#cccccc", under: true });
        expect(rect).toMatchObject({ kind: "rect", at: { x: 0.5, y: 0.75 }, w: 1, h: 0.5 });
    });

    it("draws nothing for an empty box", () => {
        expect(drawingObjects({ at: [0, 0], width: 1, height: 1, under: true })).toEqual([]);
    });
});
