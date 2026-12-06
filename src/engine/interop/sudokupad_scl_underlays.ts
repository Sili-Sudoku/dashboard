import { findRectangularBoxes } from "@/engine/interop/shared.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { isRecord } from "./sudokupad_read.ts";
import {
    type Pt,
    list,
    cellId,
    parseCell,
    points,
    normalizeColor,
    V,
    SUM,
    EMOJI_REGIONS,
} from "./sudokupad_helpers.ts";
import { expandPolyline, Skip } from "./sudokupad_linegeom.ts";
import type { Ctx4, Ctx5 } from "./sudokupad_scl_context.ts";

/** Stage 6 of the SCL import. */
export const readUnderlays = (c: Ctx4) => {
    const {
        warn,
        N,
        inGrid,
        cellAtPoint,
        drawn,
        objects,
        underlays,
        plainCircles,
        takeEdgeClue,
        regionCells,
        countCircles,
        symbolMarks,
        tintMarks,
        thermoBulbs,
    } = c;
    for (const u of underlays) {
        const at = points([u.center])?.[0];
        if (!at) continue;
        const text = typeof u.text === "string" ? u.text.replace(/️/g, "") : undefined;
        if (takeEdgeClue(at, text)) continue;
        if (text !== undefined && text !== "") {
            const name = EMOJI_REGIONS[text];
            if (!name && /^\S{1,2}$/.test(text) && inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
                // A letter. What it means is found below from the stored solution.
                symbolMarks.set(text, [...(symbolMarks.get(text) ?? []), cellAtPoint(at[0], at[1])]);
                continue;
            }
            if (!name || !inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
                drawn(u, true);
                warn(`an underlay symbol "${text}" at ${at.join(",")} was drawn without a rule`);
                continue;
            }
            const id = cellAtPoint(at[0], at[1]);
            regionCells.set(name, [...(regionCells.get(name) ?? []), id]);
            objects.push({
                kind: "text",
                at: id,
                text: typeof u.text === "string" ? u.text : text,
                style: { fontSize: 0.55, opacity: 0.8, z: 0 },
            });
        } else if (
            u.width === 0.8 &&
            u.height === 0.8 &&
            (u.rounded === true || normalizeColor(u.backgroundColor) === "#cccccc")
        ) {
            const fill = normalizeColor(u.backgroundColor) ?? "#cccccc";
            thermoBulbs.add(cellAtPoint(at[0], at[1]));
            objects.push({
                kind: "circle",
                at: cellAtPoint(at[0], at[1]),
                r: 0.4,
                style: { fill, stroke: fill, z: 1 },
            });
        } else if (
            u.rounded === true &&
            u.width === u.height &&
            typeof u.width === "number" &&
            u.width >= 0.7 &&
            u.width <= 0.9 &&
            inGrid(Math.floor(at[0]), Math.floor(at[1]))
        ) {
            // A plain circle. What it means is found below from the stored solution.
            const id = cellAtPoint(at[0], at[1]);
            plainCircles.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
        } else if (
            u.rounded === true &&
            u.width === 0.62 &&
            u.height === 0.62 &&
            inGrid(Math.floor(at[0]), Math.floor(at[1]))
        ) {
            // A small circle that counts something around itself (primesweeper). The text says what.
            const id = cellAtPoint(at[0], at[1]);
            countCircles.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.31,
                style: {
                    fill: normalizeColor(u.backgroundColor) ?? "#c1c273",
                    stroke: "#aaaaaa",
                    strokeWidth: 0.02,
                    z: 1,
                },
            });
        } else if (
            (u.width === 1 || u.width === 0.8) &&
            u.height === u.width &&
            u.rounded !== true &&
            typeof u.backgroundColor === "string" &&
            inGrid(Math.floor(at[0]), Math.floor(at[1]))
        ) {
            // A tinted cell. What the tint means is found below from the stored solution.
            const tint = u.backgroundColor.slice(0, 7).toLowerCase();
            tintMarks.set(tint, [...(tintMarks.get(tint) ?? []), cellAtPoint(at[0], at[1])]);
        } else if (u.width !== 0.9 || normalizeColor(u.backgroundColor) !== "#ffffff") {
            drawn(u, true);
            warn(
                `an underlay of an unknown kind at ${at.join(",")} (${JSON.stringify({ ...u, center: undefined })}) was drawn without a rule`,
            );
        } // else: white shading behind a symbol, no meaning
    }
    const regions: Record<string, CellId[]> = {};
    for (const [name, cells] of [...regionCells].sort(([a], [b]) => a.localeCompare(b))) {
        regions[name] = cells;
        if (cells.length !== N) warn(`the "${name}" region has ${cells.length} cells, not ${N}`);
    }
    return { regions };
};

/** Stage 7 of the SCL import. */
export const readGeometry = (c: Ctx5) => {
    const {
        data,
        warn,
        single,
        grids,
        N,
        boxGroups,
        canvasOffset,
        ringCells,
        inGrid,
        cellAtPoint,
        constraints,
        objects,
        rule,
        bulbs,
        outsideArrows,
        usedArrows,
        pendingArrows,
        regions,
    } = c;
    let regularBox: { boxWidth: number; boxHeight: number } | undefined;
    let geometry: PuzzleDefinition["geometry"] = {
        type: "composite",
        grids: grids.map((g) => ({ id: g.id, row: g.row, col: g.col, width: N, height: N })),
    };
    if (!single) constraints.unshift({ use: "sudoku", extraRegions: Object.keys(regions) });
    else {
        const rect = findRectangularBoxes(
            N,
            canvasOffset === 0
                ? boxGroups
                : boxGroups.map((g) =>
                      g.map((id) => cellId(parseCell(id)[0] - canvasOffset, parseCell(id)[1] - canvasOffset)),
                  ),
        );
        const extra = Object.keys(regions);
        regularBox = rect;
        // With a ring, the sudoku is a grid inside a composite, and each ring cell is a grid of its own.
        const withRing = (inner: { boxWidth?: number; boxHeight?: number }): PuzzleDefinition["geometry"] => ({
            type: "composite",
            grids: [
                { id: "g1", row: canvasOffset, col: canvasOffset, width: N, height: N, ...inner },
                ...ringCells.map(([r, c]) => ({ id: `o${r}x${c}`, row: r, col: c, width: 1, height: 1 })),
            ],
        });
        if (rect) {
            geometry =
                canvasOffset > 0
                    ? withRing(rect)
                    : { type: "grid", width: N, height: N, boxWidth: rect.boxWidth, boxHeight: rect.boxHeight };
            constraints.unshift(extra.length > 0 ? { use: "sudoku", extraRegions: extra } : { use: "sudoku" });
        } else {
            geometry = canvasOffset > 0 ? withRing({}) : { type: "grid", width: N, height: N };
            boxGroups.forEach((cells, i) => (regions[`fbox:${i + 1}`] = cells));
            constraints.unshift({ use: "sudoku", boxes: false, extraRegions: Object.keys(regions) });
            warn(
                "the regions are irregular (jigsaw). The rules are right, but the box lines drawn are the standard ones",
            );
        }
    }

    // Arrows: the circle at the start of the shaft is the bulb.
    const arrowShafts: CellId[][] = [];
    const cellArrows: { cell: CellId; way: [number, number] }[] = []; // small arrows inside a cell
    const arrowLines: CellId[][] = []; // the bulb and the shaft
    for (const a of list(data.arrows).filter(isRecord)) {
        const pts = points(a.wayPoints);
        if (!pts || pts.length < 2) {
            warn("an arrow without a shaft was left out");
            continue;
        }
        const arrowKey = `${Math.floor(pts[0][0])},${Math.floor(pts[0][1])}`;
        if (usedArrows.has(arrowKey)) continue;
        let best: Pt | undefined;
        let bestD = Infinity;
        for (const b of bulbs) {
            const c = points([b.center])?.[0];
            if (!c) continue;
            const d = Math.hypot(c[0] - pts[0][0], c[1] - pts[0][1]);
            if (d < bestD) [best, bestD] = [c, d];
        }
        if (!best || bestD > 0.6) {
            // Outside the grid, in a diagonal: it may belong to an outside clue, which is read further down.
            const [from, to] = [pts[0], pts[pts.length - 1]];
            const [dy, dx] = [to[0] - from[0], to[1] - from[1]];
            const reach = Math.max(Math.abs(dy), Math.abs(dx));
            if (outsideArrows.has(arrowKey)) pendingArrows.add(arrowKey);
            // The epsilon: an arrow drawn from 0.2 to 0.8 has a reach of 0.6000000000000001 in floating point.
            else if (reach > 0 && reach < 0.6 + 1e-9 && inGrid(Math.floor(from[0]), Math.floor(from[1])))
                // A small arrow inside a cell, pointing along a row, a column or a diagonal.
                cellArrows.push({
                    cell: cellAtPoint(from[0], from[1]),
                    way: [Math.round(dy / reach), Math.round(dx / reach)],
                });
            else warn(`an arrow at ${pts[0].join(",")} has no circle`);
            continue;
        }
        try {
            const cells = expandPolyline([best, ...pts.slice(1)], inGrid).slice(1);
            if (cells.length === 0) throw new Skip("no cells");
            const bulb = cellAtPoint(best[0], best[1]);
            const shaft = cells.map(([r, c]) => cellId(r, c));
            rule("Arrow", ["==", SUM(shaft), V(bulb)]);
            arrowShafts.push(shaft);
            arrowLines.push([bulb, ...shaft]);
            objects.push({
                kind: "line",
                points: [best, ...pts.slice(1)].map((p) => ({ x: p[1], y: p[0] })),
                arrow: true,
                trim: { start: 0.4, end: 0.3 },
                style: { stroke: "#aaaaaa", strokeWidth: 0.05, z: 1 },
            });
        } catch (err) {
            if (!(err instanceof Skip)) throw err;
            warn(`an arrow at ${pts[0].join(",")} was left out: ${err.message}`);
        }
    }
    for (const b of bulbs) {
        const c = points([b.center])?.[0];
        if (c)
            objects.push({
                kind: "circle",
                at: cellAtPoint(c[0], c[1]),
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
    }
    return { regularBox, geometry, arrowShafts, cellArrows, arrowLines };
};
