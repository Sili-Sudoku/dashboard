/**
 * Pure geometry for the renderer. It converts the generic visual objects of a puzzle and
 * the board state into flat lists of drawable shapes in absolute pixel coordinates.
 *
 * The renderer component (`Board.tsx`) is a thin mapping from these shapes to
 * SVG elements. Nothing here or there knows what a thermometer is.
 * It knows "path", "circle", "line", "cage" (an outline around a cell set), and so on.
 */

import type { CellId, Geometry, Point } from "@/engine/runtime/geometry.ts";
import { createGeometry } from "@/engine/runtime/geometry.ts";
import type { VisualObject } from "@/engine/runtime/puzzle.ts";
import { MARK_COLOR_COUNT, resolveMarkColor } from "@/engine/runtime/mark_colors.ts";
import type { Shape, CellTone, SelectionRing, CellShape, Scene, SceneInput } from "@/components/board/scene_types.ts";
import { penShapes } from "@/components/board/scene_pen.ts";
import { overhang, translatePoint, translateShape, type Margin } from "@/components/board/scene_margin.ts";
import { markInvalid } from "@/components/board/scene_style.ts";
import { cageOutline } from "@/components/board/scene_cage.ts";
import { describeObject } from "@/components/board/scene_object.ts";
import { gridLines } from "@/components/board/scene_lines.ts";

export type * from "@/components/board/scene_types.ts";
export { resolveStyle, resolvePointRef } from "@/components/board/scene_style.ts";
export { describeObject } from "@/components/board/scene_object.ts";
export { cageOutline } from "@/components/board/scene_cage.ts";

const DEFAULT_CELL_SIZE = 64;

/**
 * The part of a scene that a keystroke does not change: the shapes of the visual objects, the grid lines, and the size
 * of the board with its margin. All of it is already placed (shifted by the margin).
 * A large board has hundreds of shapes, so the player builds this once and reuses it for each new digit.
 */
interface StaticLayer {
    shapes: Shape[];
    gridLines: Scene["gridLines"];
    margin: Margin;
    width: number;
    height: number;
}

interface StaticKey {
    geometry: Geometry;
    cellSize: number;
    invalidIds: ReadonlySet<string> | undefined;
    absent: ReadonlySet<CellId> | undefined;
}

/** One entry for each `objects` array. The array is the same object while the objects do not change. */
const staticLayers = new WeakMap<readonly VisualObject[], { key: StaticKey; layer: StaticLayer }>();

const buildStaticLayer = (objects: readonly VisualObject[], key: StaticKey): StaticLayer => {
    const { geometry, cellSize, invalidIds, absent } = key;
    const b = geometry.bounds();
    const width = (b.maxX - b.minX) * cellSize;
    const height = (b.maxY - b.minY) * cellSize;
    const unplaced = [...objects]
        .flatMap((obj) => {
            const shapes = describeObject(obj, geometry, cellSize);
            const invalid = invalidIds && obj.id?.split(",").some((id) => invalidIds.has(id));
            return invalid ? shapes.map(markInvalid) : shapes;
        })
        .sort((a, b2) => a.style.z - b2.style.z);
    // Content that a definition places outside the grid (sandwich/X-sum/room clues, #130) gets a
    // margin on each side where it overhangs. So the viewBox does not clip it.
    // Then everything shifts right/down by the left/top margin, so the scene stays anchored
    // at the origin 0,0. Pan/zoom, culling, and the thumbnail all depend on this.
    const margin = overhang(unplaced, width, height);
    const shift = margin.left !== 0 || margin.top !== 0;
    const lines = gridLines(geometry, cellSize, absent);
    return {
        shapes: shift ? unplaced.map((s) => translateShape(s, margin.left, margin.top)) : unplaced,
        gridLines: shift
            ? lines.map((l) => ({ ...l, points: l.points.map((p) => translatePoint(p, margin.left, margin.top)) }))
            : lines,
        margin,
        width: width + margin.left + margin.right,
        height: height + margin.top + margin.bottom,
    };
};

const staticLayer = (objects: readonly VisualObject[], key: StaticKey): StaticLayer => {
    const hit = staticLayers.get(objects);
    if (
        hit &&
        hit.key.geometry === key.geometry &&
        hit.key.cellSize === key.cellSize &&
        hit.key.invalidIds === key.invalidIds &&
        hit.key.absent === key.absent
    ) {
        return hit.layer;
    }
    const layer = buildStaticLayer(objects, key);
    staticLayers.set(objects, { key, layer });
    return layer;
};

export const buildScene = (input: SceneInput): Scene => {
    const geometry = createGeometry(input.puzzle.geometry);
    const cellSize = input.puzzle.presentation.cellSize ?? DEFAULT_CELL_SIZE;

    const selected = input.selection;
    const violated = input.evaluation.violatedCells;
    const invalid = input.evaluation.invalidCells;

    // The visible value of the cursor cell (null while it is empty or hidden by fog).
    // So a hidden cell cannot reveal where its digit appears.
    const sameAs = input.highlightSameValue && input.cursor ? input.valueOf(input.cursor) : null;

    const absent = input.absentCells;
    // The session gives a new empty set each time. An empty set and no set are the same, and only the second can match.
    const layer = staticLayer(input.puzzle.objects, {
        geometry,
        cellSize,
        invalidIds: input.invalidConstraintIds,
        absent: absent && absent.size > 0 ? absent : undefined,
    });
    const { margin } = layer;

    const shownCells = absent ? geometry.cells.filter((cell) => !absent.has(cell)) : geometry.cells;
    const cells: CellShape[] = shownCells.map((cell) => {
        const p = geometry.anchor(cell, "tl");
        const hidden = input.hiddenCells.has(cell);
        return {
            cell,
            x: p.x * cellSize + margin.left,
            y: p.y * cellSize + margin.top,
            size: cellSize,
            tone: tone(cell, violated, invalid),
            ring: ring(cell, input.cursor, selected),
            // `valueOf`/`notesOf`/etc. are expected to be fog-aware already
            // (see PuzzleSession.displayState). The *mystery* value of a hidden given
            // is not passed through at all. Only the own entry of the player under it is, if any.
            // So there is nothing left to mask here.
            value: input.valueOf(cell),
            // Draw the given-digit style only when the given is shown as one.
            // While it is hidden, any value here is the own guess of the player (not authoritative), not the clue.
            given: input.isGiven(cell) && !hidden,
            notes: input.notesOf(cell),
            centerNotes: input.centerNotesOf(cell),
            ruledOutNotes: [...(input.ruledOutNotes?.get(cell) ?? [])],
            flagged: input.flaggedCells.has(cell),
            incorrect: input.incorrectCells.has(cell),
            hidden,
            marks: (input.colorsOf?.(cell) ?? []).flatMap((i) => {
                const color = resolveMarkColor(input.markPalette ?? [], i);
                // position = the digit that picks it: 1-9, and 0 for the background mark.
                return color ? [{ position: (i + 1) % MARK_COLOR_COUNT, color }] : [];
            }),
            sameValue: sameAs !== null && cell !== input.cursor && !hidden && input.valueOf(cell) === sameAs,
        };
    });

    const outline = selectionOutline(selected, input.cursor, geometry, cellSize);
    const origin = { x: margin.left, y: margin.top };
    return {
        width: layer.width,
        height: layer.height,
        viewBox: `0 0 ${layer.width} ${layer.height}`,
        cellSize,
        cells,
        gridLines: layer.gridLines,
        shapes: layer.shapes,
        selectionOutline:
            origin.x === 0 && origin.y === 0
                ? outline
                : outline.map(([a, b2]) => [
                      translatePoint(a, origin.x, origin.y),
                      translatePoint(b2, origin.x, origin.y),
                  ]),
        origin,
        pen: input.pen ? penShapes(input.pen, origin, cellSize) : [],
    };
};

/** The cursor ring already marks a lone cell. Only a larger selection gets the combined outline. */
const selectionOutline = (
    selected: ReadonlySet<CellId>,
    cursor: CellId | null,
    geometry: Geometry,
    cellSize: number,
): [Point, Point][] => {
    if (selected.size === 0 || (selected.size === 1 && selected.has(cursor as CellId))) return [];
    const scale = (p: Point): Point => ({ x: p.x * cellSize, y: p.y * cellSize });
    return cageOutline([...selected], geometry).map(([a, b]) => [scale(a), scale(b)]);
};

const tone = (cell: CellId, violated: ReadonlySet<CellId>, invalid: ReadonlySet<CellId>): CellTone => {
    if (invalid.has(cell)) return "invalid";
    if (violated.has(cell)) return "violated";
    return "normal";
};

/**
 * Selection/cursor is drawn as a ring layered on top of the tone fill (see
 * Board.tsx). It does not compete with the tone fill for the same fill color.
 * So a violated/invalid cell still visibly reacts when it is selected or at the cursor.
 */
const ring = (cell: CellId, cursor: CellId | null, selected: ReadonlySet<CellId>): SelectionRing => {
    if (cell === cursor) return "cursor";
    if (selected.has(cell)) return "selected";
    return null;
};
