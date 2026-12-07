/** Several grids in one shared coordinate space (linked and Samurai sudokus). */

import type {
    BoardLine,
    Bounds,
    CellCorner,
    CellId,
    CompositeGeometrySpec,
    Direction,
    Geometry,
    Point,
} from "@/engine/runtime/geometry_types.ts";
import { DIR_DELTA, GridCellId, parseGridCellId } from "@/engine/runtime/geometry_cells.ts";
import { GridGeometry } from "@/engine/runtime/geometry_grid.ts";

const edgeKey = (horizontal: boolean, fixed: number, at: number) => `${horizontal ? "h" : "v"}:${fixed}:${at}`;

export class CompositeGeometry implements Geometry {
    readonly cells: readonly CellId[];
    readonly regionSelectors: readonly string[];

    private readonly cellSet: Set<CellId>;
    private readonly regions = new Map<string, readonly CellId[]>();
    private readonly majorEdges = new Map<string, boolean>();
    private readonly extent: Bounds;

    constructor(spec: CompositeGeometrySpec) {
        // Data from outside can break the type, so check it. The flag keeps `spec.grids` typed as it is declared.
        const hasGrids = Array.isArray(spec.grids) && spec.grids.length > 0;
        if (!hasGrids) {
            throw new Error("a composite geometry needs at least one grid");
        }
        const present = new Set<CellId>();
        const selectors: string[] = ["all"];
        const ids = new Set<string>();

        spec.grids.forEach((g, i) => {
            const id = g.id ?? `g${i + 1}`;
            if (id === "" || /[:/]/.test(id))
                throw new Error(`grid id "${id}" must be non-empty and contain no ":" or "/"`);
            if (ids.has(id)) throw new Error(`two grids have the same id "${id}"`);
            ids.add(id);
            if (!Number.isInteger(g.row) || g.row < 0 || !Number.isInteger(g.col) || g.col < 0) {
                throw new Error(`grid "${id}": row and col must be non-negative integers`);
            }
            // A plain GridGeometry does the tiling of the grid (boxes, defaults, validation). This code only moves it.
            const local = new GridGeometry({ type: "grid", ...g });
            const move = (cell: CellId): CellId => {
                const rc = parseGridCellId(cell) as { row: number; col: number };
                return GridCellId(rc.row + g.row, rc.col + g.col);
            };
            for (const cell of local.cells) present.add(move(cell));
            for (const sel of local.regionSelectors) {
                if (sel === "all") continue;
                const name = `${id}/${sel}`;
                selectors.push(name);
                this.regions.set(name, (local.resolveRegion(sel) as readonly CellId[]).map(move));
            }
            for (const line of local.boardLines()) {
                const [a, b] = line.points as [Point, Point];
                const horizontal = a.y === b.y;
                const fixed = (horizontal ? a.y : a.x) + (horizontal ? g.row : g.col);
                const from = (horizontal ? a.x : a.y) + (horizontal ? g.col : g.row);
                const to = (horizontal ? b.x : b.y) + (horizontal ? g.col : g.row);
                for (let at = from; at < to; at++) {
                    const key = edgeKey(horizontal, fixed, at);
                    this.majorEdges.set(key, (this.majorEdges.get(key) ?? false) || line.major);
                }
            }
        });

        // Row-major over the whole space. So the order is stable in any order of the grid list.
        this.cells = [...present].sort((a, b) => {
            const pa = parseGridCellId(a) as { row: number; col: number };
            const pb = parseGridCellId(b) as { row: number; col: number };
            return pa.row - pb.row || pa.col - pb.col;
        });
        this.cellSet = present;
        this.regions.set("all", this.cells);
        this.regionSelectors = selectors;

        let [minX, minY, maxX, maxY] = [Infinity, Infinity, 0, 0];
        for (const cell of this.cells) {
            const { row, col } = parseGridCellId(cell) as { row: number; col: number };
            minX = Math.min(minX, col);
            minY = Math.min(minY, row);
            maxX = Math.max(maxX, col + 1);
            maxY = Math.max(maxY, row + 1);
        }
        this.extent = { minX, minY, maxX, maxY };
    }

    has(cell: CellId): boolean {
        return this.cellSet.has(cell);
    }

    private require(cell: CellId): { row: number; col: number } {
        const rc = parseGridCellId(cell);
        if (!rc || !this.cellSet.has(cell)) throw new Error(`cell ${cell} is not part of this geometry`);
        return rc;
    }

    center(cell: CellId): Point {
        const { row, col } = this.require(cell);
        return { x: col + 0.5, y: row + 0.5 };
    }

    anchor(cell: CellId, corner: CellCorner): Point {
        const { row, col } = this.require(cell);
        const dx = corner === "tr" || corner === "br" ? 1 : corner === "c" ? 0.5 : 0;
        const dy = corner === "bl" || corner === "br" ? 1 : corner === "c" ? 0.5 : 0;
        return { x: col + dx, y: row + dy };
    }

    neighbors(cell: CellId): readonly CellId[] {
        const { row, col } = this.require(cell);
        return Object.values(DIR_DELTA)
            .map(({ dr, dc }) => GridCellId(row + dr, col + dc))
            .filter((c) => this.cellSet.has(c));
    }

    adjacent(a: CellId, b: CellId): boolean {
        const pa = this.require(a);
        const pb = this.require(b);
        return Math.abs(pa.row - pb.row) + Math.abs(pa.col - pb.col) === 1;
    }

    resolveRegion(selector: string): readonly CellId[] | undefined {
        return this.regions.get(selector);
    }

    bounds(): Bounds {
        return this.extent;
    }

    /** The lines of every grid in the shared space. A shared edge appears once (heavy if any grid says so).
     *  Collinear runs are joined. */
    boardLines(): readonly BoardLine[] {
        const runs = new Map<string, { horizontal: boolean; fixed: number; major: boolean; at: number[] }>();
        for (const [key, major] of this.majorEdges) {
            const [kind, fixedRaw, atRaw] = key.split(":") as [string, string, string];
            const run = `${kind}:${fixedRaw}:${major}`;
            const entry = runs.get(run) ?? { horizontal: kind === "h", fixed: Number(fixedRaw), major, at: [] };
            entry.at.push(Number(atRaw));
            runs.set(run, entry);
        }
        const lines: BoardLine[] = [];
        for (const { horizontal, fixed, major, at } of runs.values()) {
            at.sort((x, y) => x - y);
            let start = at[0];
            for (let i = 0; i < at.length; i++) {
                const last = at[i];
                if (i + 1 < at.length && at[i + 1] === last + 1) continue;
                const [p, q] = horizontal
                    ? [
                          { x: start, y: fixed },
                          { x: last + 1, y: fixed },
                      ]
                    : [
                          { x: fixed, y: start },
                          { x: fixed, y: last + 1 },
                      ];
                lines.push({ points: [p, q], major });
                start = at[i + 1];
            }
        }
        return lines;
    }

    /** Steps across a gap between grids. So the keyboard can go from one board to the next. */
    step(cell: CellId, dir: Direction): CellId | undefined {
        const { row, col } = this.require(cell);
        const { dr, dc } = DIR_DELTA[dir];
        const { minX, minY, maxX, maxY } = this.extent;
        for (let r = row + dr, c = col + dc; r >= minY && r < maxY && c >= minX && c < maxX; r += dr, c += dc) {
            const next = GridCellId(r, c);
            if (this.cellSet.has(next)) return next;
        }
        return undefined;
    }
}
