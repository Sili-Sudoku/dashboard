/** A rectangular grid geometry. A 9x9 sudoku is one of these. */

import type {
    BoardLine,
    Bounds,
    CellCorner,
    CellId,
    Direction,
    Geometry,
    GridGeometrySpec,
    Point,
} from "@/engine/runtime/geometry_types.ts";
import { DIR_DELTA, GridCellId, parseGridCellId } from "@/engine/runtime/geometry_cells.ts";

export class GridGeometry implements Geometry {
    readonly width: number;
    readonly height: number;
    readonly boxWidth: number;
    readonly boxHeight: number;

    readonly cells: readonly CellId[];
    readonly regionSelectors: readonly string[];

    /**
     * False when the box size is a default (the spec does not give it) on a dimension that is not a perfect square.
     * Then there is no natural box subdivision.
     * If the default were the whole dimension, "box:0" would be the entire grid.
     * Its allDifferent would then be a guaranteed pigeonhole violation.
     * In that case the geometry emits no "box:" selectors, not one bad selector.
     */
    private readonly boxesEnabled: boolean;

    private readonly cellSet: Set<CellId>;

    constructor(spec: GridGeometrySpec) {
        if (!Number.isInteger(spec.width) || spec.width <= 0) {
            throw new Error(`grid width must be a positive integer, got ${spec.width}`);
        }
        if (!Number.isInteger(spec.height) || spec.height <= 0) {
            throw new Error(`grid height must be a positive integer, got ${spec.height}`);
        }

        this.width = spec.width;
        this.height = spec.height;
        const widthHasDefaultBox = spec.boxWidth !== undefined || isPerfectSquare(spec.width);
        const heightHasDefaultBox = spec.boxHeight !== undefined || isPerfectSquare(spec.height);
        this.boxWidth = spec.boxWidth ?? defaultBox(spec.width);
        this.boxHeight = spec.boxHeight ?? defaultBox(spec.height);
        this.boxesEnabled = widthHasDefaultBox && heightHasDefaultBox;

        const cells: CellId[] = [];
        for (let row = 0; row < this.height; row++) {
            for (let col = 0; col < this.width; col++) {
                cells.push(GridCellId(row, col));
            }
        }
        this.cells = cells;
        this.cellSet = new Set(cells);

        const selectors: string[] = ["all"];
        for (let r = 0; r < this.height; r++) selectors.push(`row:${r}`);
        for (let c = 0; c < this.width; c++) selectors.push(`col:${c}`);
        if (this.boxesEnabled) {
            const boxesAcross = Math.ceil(this.width / this.boxWidth);
            const boxesDown = Math.ceil(this.height / this.boxHeight);
            const boxCount = boxesAcross * boxesDown;
            for (let b = 0; b < boxCount; b++) selectors.push(`box:${b}`);
        }
        this.regionSelectors = selectors;
    }

    has(cell: CellId): boolean {
        return this.cellSet.has(cell);
    }

    private require(cell: CellId): { row: number; col: number } {
        const rc = parseGridCellId(cell);
        if (!rc || !this.cellSet.has(cell)) {
            throw new Error(`cell ${cell} is not part of this geometry`);
        }
        return rc;
    }

    center(cell: CellId): Point {
        const { row, col } = this.require(cell);
        return { x: col + 0.5, y: row + 0.5 };
    }

    anchor(cell: CellId, corner: CellCorner): Point {
        const { row, col } = this.require(cell);
        switch (corner) {
            case "tl":
                return { x: col, y: row };
            case "tr":
                return { x: col + 1, y: row };
            case "bl":
                return { x: col, y: row + 1 };
            case "br":
                return { x: col + 1, y: row + 1 };
            case "c":
                return { x: col + 0.5, y: row + 0.5 };
        }
    }

    neighbors(cell: CellId): readonly CellId[] {
        const { row, col } = this.require(cell);
        const out: CellId[] = [];
        for (const { dr, dc } of Object.values(DIR_DELTA)) {
            const nr = row + dr;
            const nc = col + dc;
            if (nr >= 0 && nr < this.height && nc >= 0 && nc < this.width) {
                out.push(GridCellId(nr, nc));
            }
        }
        return out;
    }

    adjacent(a: CellId, b: CellId): boolean {
        const pa = this.require(a);
        const pb = this.require(b);
        return Math.abs(pa.row - pb.row) + Math.abs(pa.col - pb.col) === 1;
    }

    resolveRegion(selector: string): readonly CellId[] | undefined {
        if (selector === "all") return this.cells;

        const [kind, rawIndex] = selector.split(":");
        const index = Number(rawIndex);
        if (!Number.isInteger(index) || index < 0) return undefined;

        if (kind === "row") {
            if (index >= this.height) return undefined;
            return range(this.width).map((col) => GridCellId(index, col));
        }
        if (kind === "col") {
            if (index >= this.width) return undefined;
            return range(this.height).map((row) => GridCellId(row, index));
        }
        if (kind === "box") {
            if (!this.boxesEnabled) return undefined;
            const boxesAcross = Math.ceil(this.width / this.boxWidth);
            const boxesDown = Math.ceil(this.height / this.boxHeight);
            if (index >= boxesAcross * boxesDown) return undefined;
            const boxRow = Math.floor(index / boxesAcross);
            const boxCol = index % boxesAcross;
            const out: CellId[] = [];
            for (let r = 0; r < this.boxHeight; r++) {
                for (let c = 0; c < this.boxWidth; c++) {
                    const row = boxRow * this.boxHeight + r;
                    const col = boxCol * this.boxWidth + c;
                    if (row < this.height && col < this.width) {
                        out.push(GridCellId(row, col));
                    }
                }
            }
            return out;
        }
        return undefined;
    }

    bounds(): Bounds {
        return { minX: 0, minY: 0, maxX: this.width, maxY: this.height };
    }

    boardLines(): readonly BoardLine[] {
        const lines: BoardLine[] = [];
        for (let x = 0; x <= this.width; x++) {
            lines.push({
                points: [
                    { x, y: 0 },
                    { x, y: this.height },
                ],
                major: x % this.boxWidth === 0,
            });
        }
        for (let y = 0; y <= this.height; y++) {
            lines.push({
                points: [
                    { x: 0, y },
                    { x: this.width, y },
                ],
                major: y % this.boxHeight === 0,
            });
        }
        return lines;
    }

    step(cell: CellId, dir: Direction): CellId | undefined {
        const { row, col } = this.require(cell);
        const { dr, dc } = DIR_DELTA[dir];
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= this.height || nc < 0 || nc >= this.width) return undefined;
        return GridCellId(nr, nc);
    }
}

const isPerfectSquare = (n: number): boolean => {
    const root = Math.round(Math.sqrt(n));
    return root * root === n;
};

const defaultBox = (n: number): number => {
    const root = Math.round(Math.sqrt(n));
    return root * root === n ? root : n;
};

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
