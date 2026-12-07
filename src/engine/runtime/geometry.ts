/**
 * Geometry describes the spatial structure of a puzzle.
 * It defines which cells exist, where they are in 2D space, which named regions group them,
 * and which cells are adjacent.
 *
 * The runtime uses only this interface.
 * A 9x9 Sudoku board is one `GridGeometry` instance.
 * The engine does not assume 9, a square, or even a grid.
 * A different geometry (hex, overlapping boards, a giant world) can implement the same surface.
 * It does not change the constraint evaluator, the session, or the renderer.
 */

import type { Geometry, GeometrySpec } from "@/engine/runtime/geometry_types.ts";
import { GridGeometry } from "@/engine/runtime/geometry_grid.ts";
import { CompositeGeometry } from "@/engine/runtime/geometry_composite.ts";

export type * from "@/engine/runtime/geometry_types.ts";
export { regionKind, GridCellId, parseGridCellId } from "@/engine/runtime/geometry_cells.ts";
export { GridGeometry, CompositeGeometry };

/** "9×9" for a grid, "21×21, 5 grids" for a composite. */
export const describeGeometry = (spec: GeometrySpec): string =>
    spec.type === "grid"
        ? `${spec.width}×${spec.height}`
        : (() => {
              const { maxX, maxY } = new CompositeGeometry(spec).bounds();
              return `${maxX}×${maxY}, ${spec.grids.length} grids`;
          })();

const build = (spec: GeometrySpec): Geometry => {
    switch (spec.type) {
        case "grid":
            return new GridGeometry(spec);
        case "composite":
            return new CompositeGeometry(spec);
        default:
            throw new Error(`unknown geometry type: ${(spec as { type: string }).type}`);
    }
};

/** A geometry is fixed by its constructor, and the board asks for one on every keystroke (scene, evaluation).
 *  A large composite takes tens of milliseconds to build, so one spec object builds one geometry. A spec is
 *  data that nobody changes in place: an edit makes a new object, and then it makes a new geometry. */
const geometryCache = new WeakMap<GeometrySpec, Geometry>();

export const createGeometry = (spec: GeometrySpec): Geometry => {
    let geometry = geometryCache.get(spec);
    if (!geometry) {
        geometry = build(spec);
        geometryCache.set(spec, geometry);
    }
    return geometry;
};
