import { findRectangularBoxes } from "@/engine/interop/shared.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { cellId, parseCell, points, normalizeColor, EMOJI_REGIONS } from "./sudokupad_helpers.ts";
import type { Ctx5, Ctx6 } from "./sudokupad_scl_context.ts";

/** Stage 6 of the SCL import. */
export const readUnderlays = (c: Ctx5) => {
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
export const readGeometry = (c: Ctx6) => {
    const { warn, single, grids, N, boxGroups, canvasOffset, ringCells, constraints, regions } = c;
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

    return { regularBox, geometry };
};
