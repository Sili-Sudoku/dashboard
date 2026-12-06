/** The types of a scene: the input, the cell shapes and the drawable shapes. */

import type { CellId, Point } from "@/engine/runtime/geometry.ts";
import type { CompiledPuzzle, PatternName } from "@/engine/runtime/puzzle.ts";
import type { EvaluationResult } from "@/engine/runtime/evaluate.ts";
import { type PenState } from "@/engine/runtime/pen.ts";

export interface SceneInput {
    puzzle: CompiledPuzzle;
    /**
     * Expected to be fog-aware already (see `PuzzleSession.displayState`).
     * For a hidden given, this must be the own entry of the player, if any, and not
     * the real value of the given. This module does not mask it further.
     */
    valueOf: (cell: CellId) => number | null;
    notesOf: (cell: CellId) => readonly number[];
    centerNotesOf: (cell: CellId) => readonly number[];
    /** Cells flagged by PuzzleSession.checkNotesOnLeave/checkAgainstSolution (a bad note elimination). */
    flaggedCells: ReadonlySet<CellId>;
    /** Cells flagged by PuzzleSession.checkAgainstSolution as holding a value that does not match the solution. */
    incorrectCells: ReadonlySet<CellId>;
    /** Structural given-ness, independent of fog. `buildScene` combines it with `hiddenCells` itself. */
    isGiven: (cell: CellId) => boolean;
    selection: ReadonlySet<CellId>;
    cursor: CellId | null;
    evaluation: EvaluationResult;
    /** Cells that fog still hides (see `runtime/fog.ts`). */
    hiddenCells: ReadonlySet<CellId>;
    /**
     * Cells not on the board yet (an `appear` of a dynamic rule).
     * They are left out of the scene, with the lines around them.
     */
    absentCells?: ReadonlySet<CellId>;
    /** Compiled constraint ids (see `compile.ts`'s `solutionViolations`) to draw
     *  in red instead of their normal style. Example: the visual builder on the Author page
     *  shows a constraint that conflicts with the declared solution of the puzzle,
     *  and does not hide it. */
    invalidConstraintIds?: ReadonlySet<string>;
    /** Flag every other cell that shows the same value as the cursor cell.
     *  This is only visual. It does not change the real selection or cursor. */
    highlightSameValue?: boolean;
    /** The note digits that a placed digit already rules out, for each cell. They are drawn as wrong. */
    ruledOutNotes?: ReadonlyMap<CellId, ReadonlySet<number>>;
    /** Colour marks for each cell, as palette indices, resolved against `markPalette`. */
    colorsOf?: (cell: CellId) => readonly number[];
    markPalette?: readonly string[];
    /** The pen layer of the player: freehand lines and X/O marks, drawn over the digits. */
    pen?: PenState;
}

export type CellTone = "normal" | "violated" | "invalid";

/** Which selection ring (if any) to draw on top of the tone fill. */
export type SelectionRing = "selected" | "cursor" | null;

export interface CellShape {
    cell: CellId;
    x: number;
    y: number;
    size: number;
    tone: CellTone;
    ring: SelectionRing;
    value: number | null;
    given: boolean;
    notes: readonly number[];
    centerNotes: readonly number[];
    /** The notes (corner and centre) that a placed digit already rules out. */
    ruledOutNotes: readonly number[];
    /** Flagged by checkNotesOnLeave/checkAgainstSolution. The notes left do not include the solution digit. */
    flagged: boolean;
    /** Flagged by checkAgainstSolution: the placed value does not match the solution. */
    incorrect: boolean;
    /** Still hidden by fog. The renderer paints over it, so the value under it does not leak. */
    hidden: boolean;
    /** Shows the same value as the cursor cell. It is a passive highlight, separate from tone and ring. */
    sameValue: boolean;
    /** Colour marks in palette order: the digit that picks each (1-9, 0 = background) and its resolved colour. */
    marks: readonly { position: number; color: string }[];
}

export type Shape =
    | { kind: "polyline"; points: Point[]; style: ResolvedStyle; rounded: boolean }
    | { kind: "polygon"; points: Point[]; style: ResolvedStyle }
    | { kind: "circle"; cx: number; cy: number; r: number; style: ResolvedStyle }
    | { kind: "rect"; x: number; y: number; w: number; h: number; style: ResolvedStyle }
    | { kind: "text"; x: number; y: number; text: string; fontSize: number; bold?: boolean; style: ResolvedStyle }
    | { kind: "arrowhead"; at: Point; angle: number; size: number; style: ResolvedStyle }
    | {
          kind: "cage";
          segments: [Point, Point][];
          label?: { x: number; y: number; text: string };
          style: ResolvedStyle;
      };

export interface ResolvedStyle {
    stroke: string;
    fill: string;
    strokeWidth: number;
    dashed: boolean;
    opacity: number;
    z: number;
    /** A repeating pattern or a picture in place of the plain colour (see `ShapeNode`). */
    pattern?: PatternName;
    image?: string;
    /** Pixels per cell, so the tile of a pattern scales with the board. Set when there is a pattern or image. */
    unit?: number;
    /** The box that a picture is fitted to: the extent of the whole object, not of each cell. */
    bounds?: { x: number; y: number; w: number; h: number };
}

export interface Scene {
    width: number;
    height: number;
    viewBox: string;
    cellSize: number;
    cells: CellShape[];
    /** Thick lines between boxes / around the board. */
    gridLines: { points: Point[]; weight: number }[];
    /** Visual objects (constraint graphics), sorted by z. */
    shapes: Shape[];
    /** One combined outline around the multi-cell selection, in board pixels. */
    selectionOutline: [Point, Point][];
    /** Where the top-left corner of the grid is in the scene (the margin kept for outside clues). */
    origin: Point;
    /** The pen layer as shapes, drawn above everything else. */
    pen: Shape[];
}
