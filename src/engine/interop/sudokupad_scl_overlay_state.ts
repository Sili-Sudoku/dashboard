import { type OutsideClue } from "@/engine/interop/sudokupad_outside.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { isRecord } from "./sudokupad_read.ts";
import { type Pt, list, cellId, points } from "./sudokupad_helpers.ts";
import type { Ctx2 } from "./sudokupad_scl_context.ts";

/** Stage 3b of the SCL import: the lists that the overlay and underlay stages fill. */
export const declareOverlayState = (c: Ctx2) => {
    const { data, single, N, canvasOffset, inGrid } = c;
    // Overlays and underlays.
    const overlays = list(data.overlays).filter(isRecord);
    const underlays = list(data.underlays).filter(isRecord);
    const bulbs = overlays.filter((o) => o.width === 0.82 && o.text == null);
    const plainCircles: CellId[] = [];
    const lineCircles = new Set<CellId>(); // circles of width 0.83: on a line, or alone
    const cellDots: CellId[] = []; // small circles in the middle of a cell
    const cornerSquares = new Set<string>(); // "row,col" of the squares where cells meet
    const cornerDots = new Set<string>(); // "row,col" of the dots where cells meet
    const dotTexts: { at: Pt; text: string }[] = []; // the number or letter in a dot
    const quadCircles: { at: Pt; cells: CellId[]; digits: number[] }[] = [];
    const quadDigits: { at: Pt; digit: number }[] = [];
    const betweenEnds = new Set<CellId>();
    // Numbers written just outside the grid, next to a row or column: the clues of skyscrapers, X-sums and the like.
    const edgeClues: OutsideClue[] = [];
    // An arrow drawn outside the grid in a diagonal says that the clue next to it looks along that diagonal.
    const outsideArrows = new Map<string, [number, number]>();
    const usedArrows = new Set<string>();
    const pendingArrows = new Set<string>(); // outside arrows that no circle claims: they wait for a clue
    for (const a of list(data.arrows).filter(isRecord)) {
        const pts = points(a.wayPoints);
        if (!pts || pts.length < 2) continue;
        const [r, c] = pts[0];
        const [dr, dc] = [pts[pts.length - 1][0] - r, pts[pts.length - 1][1] - c];
        if ((r < 0 || c < 0 || r > N || c > N) && Math.abs(dr) > 0.05 && Math.abs(dc) > 0.05)
            outsideArrows.set(`${Math.floor(r)},${Math.floor(c)}`, [Math.sign(dr), Math.sign(dc)]);
    }
    const takeEdgeClue = (at: Pt, text: string | undefined): boolean => {
        if (!single || canvasOffset !== 0 || text === undefined || !/^\d{1,3}$/.test(text)) return false;
        const [r, c] = at;
        const span = Array.from({ length: N }, (_, k) => k);
        const value = Number(text);
        const key = `${Math.floor(r)},${Math.floor(c)}`;
        const way = outsideArrows.get(key);
        if (way) {
            const line: CellId[] = [];
            for (
                let [a, b] = [Math.floor(r) + way[0], Math.floor(c) + way[1]];
                inGrid(a, b);
                [a, b] = [a + way[0], b + way[1]]
            )
                line.push(cellId(a, b));
            if (line.length === 0) return false;
            edgeClues.push({ value, side: "diagonal", line });
            usedArrows.add(key);
            return true;
        }
        if (r < 0 && c > 0 && c < N)
            edgeClues.push({ value, side: "top", line: span.map((k) => cellId(k, Math.floor(c))) });
        else if (r > N && c > 0 && c < N)
            edgeClues.push({ value, side: "bottom", line: [...span].reverse().map((k) => cellId(k, Math.floor(c))) });
        else if (c < 0 && r > 0 && r < N)
            edgeClues.push({ value, side: "left", line: span.map((k) => cellId(Math.floor(r), k)) });
        else if (c > N && r > 0 && r < N)
            edgeClues.push({ value, side: "right", line: [...span].reverse().map((k) => cellId(Math.floor(r), k)) });
        else return false;
        return true;
    };
    return {
        overlays,
        underlays,
        bulbs,
        plainCircles,
        lineCircles,
        cellDots,
        cornerSquares,
        cornerDots,
        dotTexts,
        quadCircles,
        quadDigits,
        betweenEnds,
        edgeClues,
        outsideArrows,
        usedArrows,
        pendingArrows,
        takeEdgeClue,
    };
};
