import type { CellId } from "@/engine/runtime/geometry.ts";
import { type Pt, num, cellId, points, normalizeColor, near } from "./sudokupad_helpers.ts";
import { BETWEEN_TEXT, BETWEEN_COLOR } from "./sudokupad_linegeom.ts";
import type { Ctx3, Ctx4 } from "./sudokupad_scl_context.ts";

/** One overlay that sits on a cell border or a corner, or is a small mark: the kinds that need no other stage. */
const readMarkOverlay = (
    c: Ctx3,
    o: Record<string, unknown>,
    at: Pt,
    w: number,
    text: string | undefined,
    bg: string | undefined,
) => {
    const {
        warn,
        kropkiOk,
        ringCells,
        inGrid,
        cellAtPoint,
        drawn,
        edgeCells,
        constraints,
        objects,
        cornerDots,
        dotTexts,
        quadCircles,
        cellDots,
        betweenEnds,
    } = c;
    const onLattice = Number.isInteger(at[0]) || Number.isInteger(at[1]); // on a cell border or a corner
    if (
        w >= 0.3 &&
        w <= 0.4 &&
        text === undefined &&
        onLattice &&
        !(kropkiOk && (bg === "#ffffff" || bg === "#000000") && !(Number.isInteger(at[0]) && Number.isInteger(at[1])))
    ) {
        cornerDots.add(`${at[0]},${at[1]}`); // a dot where cells meet (a sum dot, say)
    } else if (w <= 0.1 && text !== undefined && /^[1-9A-Za-z]\d?$/.test(text)) {
        dotTexts.push({ at, text });
    } else if (w === 0.62) {
        const r = Math.round(at[0]);
        const c = Math.round(at[1]);
        const cells = [
            [r - 1, c - 1],
            [r - 1, c],
            [r, c - 1],
            [r, c],
        ];
        if (!Number.isInteger(at[0]) || !Number.isInteger(at[1]) || cells.some(([a, b]) => !inGrid(a, b)))
            warn(`a quadruple circle at ${at.join(",")} is not on a 2x2 corner of a grid`);
        else quadCircles.push({ at, cells: cells.map(([a, b]) => cellId(a, b)), digits: [] });
    } else if ((text === "V" || text === "X") && w < 0.5) {
        const e = edgeCells(at[0], at[1]);
        if (e) constraints.push({ use: "xv", cells: e, target: text === "V" ? 5 : 10 });
        else warn(`a ${text} at ${at.join(",")} is not between two cells`);
    } else if (kropkiOk && text === undefined && w < 0.4 && (bg === "#ffffff" || bg === "#000000")) {
        const e = edgeCells(at[0], at[1]);
        if (e) constraints.push({ use: bg === "#000000" ? "kropkiRatio" : "kropkiDifference", cells: e });
        else warn(`a dot at ${at.join(",")} is not between two cells`);
    } else if (bg === BETWEEN_COLOR && text === undefined) {
        if (!inGrid(Math.floor(at[0]), Math.floor(at[1])))
            warn(`a between-line circle at ${at.join(",")} is outside the grids`);
        else {
            const id = cellAtPoint(at[0], at[1]);
            betweenEnds.add(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.275,
                style: { fill: "#dadaef", stroke: "#b9b9e6", strokeWidth: 0.02, z: 2 },
            });
        }
    } else if (
        text === undefined &&
        w < 0.4 &&
        bg !== undefined &&
        inGrid(Math.floor(at[0]), Math.floor(at[1])) &&
        !Number.isInteger(at[0]) &&
        !Number.isInteger(at[1])
    ) {
        // A small circle in the middle of a cell (a "yellow circle on a line"). The text says what it means.
        const id = cellAtPoint(at[0], at[1]);
        cellDots.push(id);
        objects.push({
            kind: "circle",
            at: id,
            r: w / 2,
            style: { fill: bg, stroke: "#555555", strokeWidth: 0.02, z: 3 },
        });
    } else if (text === undefined && ringCells.some(([r, c]) => r === Math.floor(at[0]) && c === Math.floor(at[1]))) {
        // The outline that marks an outside cell: the cell itself is drawn by the board.
    } else {
        drawn(o, false);
        warn(`an overlay of an unknown kind at ${at.join(",")} (width ${w}) was drawn without a rule`);
    }
};

/** Stage 4 of the SCL import. */
export const readOverlays = (c: Ctx3) => {
    const {
        warn,
        rulesText,
        inGrid,
        cellAtPoint,
        objects,
        overlays,
        plainCircles,
        lineCircles,
        cornerSquares,
        betweenEnds,
        takeEdgeClue,
    } = c;
    for (const o of overlays) {
        const at = points([o.center])?.[0];
        const w = num(o.width);
        if (!at || w === undefined) {
            warn("an overlay without a position was left out");
            continue;
        }
        const text = typeof o.text === "string" || typeof o.text === "number" ? String(o.text) || undefined : undefined;
        const bg = normalizeColor(o.backgroundColor);
        if (w === 0.83 && text === undefined && inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
            // A circle on a line (double arrows) or on its own (counting circles).
            const id = cellAtPoint(at[0], at[1]);
            lineCircles.add(id);
            if (/counting circles?/i.test(rulesText)) plainCircles.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
            continue;
        }
        if (w === 0.82 && text === undefined) {
            // An arrow circle, handled with the arrows. With between lines, it is also the end of a between line.
            const inside = inGrid(Math.floor(at[0]), Math.floor(at[1]));
            if (BETWEEN_TEXT.test(rulesText) && inside) betweenEnds.add(cellAtPoint(at[0], at[1]));
            continue;
        }
        if (takeEdgeClue(at, text)) continue;
        if (w === 0.52 && text === undefined && Number.isInteger(at[0]) && Number.isInteger(at[1])) {
            cornerSquares.add(`${at[0]},${at[1]}`); // a square where cells meet (an intersection clue, say)
            continue;
        }
        readMarkOverlay(c, o, at, w, text, bg);
    }
    // A number in a quadruple circle is a digit of it. A number on a bare dot where cells meet belongs to that dot.
    const sumDots: { at: Pt; text: string }[] = [];
    return { sumDots };
};

/** Stage 5 of the SCL import. */
export const declareUnderlayState = (c: Ctx4) => {
    const { warn, constraints, objects, cornerSquares, cornerDots, dotTexts, quadCircles, quadDigits, sumDots } = c;
    const intersections: { at: Pt; n: number }[] = [];
    for (const d of dotTexts) {
        const owner = quadCircles.find((q) => near(q.at[0], d.at[0], 0.5) && near(q.at[1], d.at[1], 0.5));
        if (owner && /^[1-9]$/.test(d.text)) quadDigits.push({ at: d.at, digit: Number(d.text) });
        else if (cornerSquares.has(`${d.at[0]},${d.at[1]}`) && /^\d+$/.test(d.text))
            intersections.push({ at: d.at, n: Number(d.text) });
        else if (cornerDots.has(`${d.at[0]},${d.at[1]}`)) sumDots.push(d);
        else {
            objects.push({
                kind: "text",
                at: { x: d.at[1], y: d.at[0] },
                text: d.text,
                style: { fontSize: 0.3, z: 4 },
            });
            warn(`the text "${d.text}" at ${d.at.join(",")} is not in a dot, so it was drawn without a rule`);
        }
    }
    for (const d of quadDigits) {
        const owner = quadCircles.find((q) => near(q.at[0], d.at[0], 0.5) && near(q.at[1], d.at[1], 0.5));
        if (owner) owner.digits.push(d.digit);
        else warn(`a digit ${d.digit} at ${d.at.join(",")} is not in a quadruple circle`);
    }
    for (const q of quadCircles) {
        if (q.digits.length === 0) warn(`the quadruple circle at ${q.at.join(",")} has no digits`);
        else constraints.push({ use: "quadruple", cells: q.cells, values: q.digits.sort((a, b) => a - b) });
    }

    // Underlays: thermometer bulbs, extra-region symbols and the shading behind them.
    const regionCells = new Map<string, CellId[]>();
    const countCircles: CellId[] = []; // small circles that count the primes around them, say
    const symbolMarks = new Map<string, CellId[]>(); // letters on cells
    const tintMarks = new Map<string, CellId[]>(); // cells tinted one colour
    const thermoBulbs = new Set<CellId>(); // where a thermometer starts, when the puzzle draws its bulbs
    return { intersections, regionCells, countCircles, symbolMarks, tintMarks, thermoBulbs };
};
