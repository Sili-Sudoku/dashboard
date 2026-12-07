/** The types of a geometry: the interface, the points and the specs. */

export type CellId = string;

/** A point in geometry units (1 unit = 1 cell). The renderer scales it. */
export interface Point {
    x: number;
    y: number;
}

/** Axis-aligned bounds in geometry units. The renderer uses them to size a viewport. */
export interface Bounds {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

/** One visible line of the board structure, in geometry units. */
export interface BoardLine {
    points: readonly Point[];
    /** True for region boundaries (box edges and outer border of a sudoku). False for plain cell dividers. */
    major: boolean;
}

export interface Geometry {
    /** All cells that can hold a value, in a stable order. */
    readonly cells: readonly CellId[];

    has(cell: CellId): boolean;

    /** The centre of a cell in geometry units. */
    center(cell: CellId): Point;

    /**
     * A named corner or anchor of a cell, for example "tl" | "tr" | "bl" | "br" | "c".
     * Visual objects use it to trace cell outlines.
     */
    anchor(cell: CellId, corner: CellCorner): Point;

    /** The orthogonal neighbours of a cell (cells that share an edge with it). */
    neighbors(cell: CellId): readonly CellId[];

    /** True if two cells share an edge. */
    adjacent(a: CellId, b: CellId): boolean;

    /**
     * Resolve a region selector to a list of cells.
     * Constraints use selectors to refer to groups. The engine does not need to know what a "box" is:
     *   "row:0" "col:8" "box:4"  -> groups that the geometry defines
     *   "all"                    -> every cell
     * An unknown selector returns `undefined`.
     * Then the caller can use the named regions of the puzzle.
     */
    resolveRegion(selector: string): readonly CellId[] | undefined;

    /** Names of the regions that the geometry defines (for tooling and debugging). */
    readonly regionSelectors: readonly string[];

    /** The total bounds in geometry units. */
    bounds(): Bounds;

    /**
     * The lines that give the board its structure: cell dividers and the heavier region boundaries.
     * The geometry owns them because only the geometry knows what its regions look like
     * (boxes on a grid, hexes on a hex board).
     * The renderer styles `major` lines and other lines differently and scales them to pixels.
     */
    boardLines(): readonly BoardLine[];

    /** One step in a direction, for keyboard navigation. Returns undefined at an edge. */
    step(cell: CellId, dir: Direction): CellId | undefined;
}

export type CellCorner = "tl" | "tr" | "bl" | "br" | "c";
export type Direction = "up" | "down" | "left" | "right";

export interface GridGeometrySpec {
    type: "grid";
    width: number;
    height: number;
    /** Box (region) size. If omitted, the default is sqrt(width) x sqrt(height). */
    boxWidth?: number;
    boxHeight?: number;
}

/**
 * Several independent grids in one shared coordinate space (linked and Samurai sudokus, boards with a gap).
 * Cells keep the plain `rNcM` names, but N and M count across the whole space, so a constraint can address
 * a cell without knowing its grid. Grids can overlap (a shared cell exists once) and can leave gaps.
 *
 * Each grid has its own regions, named `<grid id>/row:0`, `<grid id>/box:4`, and so on (`all` is every cell).
 * A definition such as `sudoku` walks the selectors, so it constrains each grid on its own.
 * A plain `row:0` does not exist here, because it is ambiguous.
 */
export interface CompositeGridSpec {
    /** Prefix of the region selectors of this grid. The default is `g1`, `g2`, and so on, by position. */
    id?: string;
    /** The position of the top-left cell of the grid in the shared space (0-based). */
    row: number;
    col: number;
    width: number;
    height: number;
    boxWidth?: number;
    boxHeight?: number;
}

export interface CompositeGeometrySpec {
    type: "composite";
    grids: readonly CompositeGridSpec[];
}

export type GeometrySpec = GridGeometrySpec | CompositeGeometrySpec;
