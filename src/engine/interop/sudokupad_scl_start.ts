import { LIMITS } from "@/engine/runtime/serialization.ts";
import { drawingObjects } from "@/engine/interop/sudokupad_visual.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { type ConstraintSpec, type VisualObject } from "@/engine/runtime/puzzle.ts";
import { isRecord, readScl } from "./sudokupad_read.ts";
import { type Pt, list, num, cellId, parseCell, points, normalizeColor, GRID } from "./sudokupad_helpers.ts";
import { type Grid, findGrids, singleGrid } from "./sudokupad_grids.ts";
import { lineKindsFromRules } from "./sudokupad_linegeom.ts";
import type { Ctx0 } from "./sudokupad_scl_context.ts";

/** Stage 1 of the SCL import. */
export const readHeader = (input: unknown) => {
    const data = readScl(input);
    if (data instanceof Error) return data;
    const meta: Record<string, unknown> = isRecord(data.metadata) ? { ...data.metadata } : {};
    // The abbreviated format keeps the title, rules and solution as "key: text" cages with no cells.
    for (const cage of list(data.cages)) {
        if (!isRecord(cage) || cage.cells !== undefined || typeof cage.value !== "string") continue;
        const m = /^(\w+):\s*([\s\S]*)$/.exec(cage.value);
        if (m && meta[m[1]] === undefined) meta[m[1]] = m[2];
    }
    const warnings: string[] = [];
    const warn = (msg: string) => {
        if (warnings.length < 60) warnings.push(msg);
        else if (warnings.length === 60) warnings.push("…more warnings left out");
    };

    const cages = list(data.cages);
    // Two layouts. The banner is many 9x9 grids, found from hidden "region" cages. A single puzzle is one grid with
    // its boxes listed in a top-level "regions".
    const single = !cages.some((c) => isRecord(c) && c.type === "region") && list(data.regions).length > 0;
    let grids: Grid[];
    let N = GRID;
    let boxGroups: CellId[][] = [];
    let canvasOffset = 0;
    if (single) {
        const one = singleGrid(data);
        if (one instanceof Error) return one;
        N = one.size;
        boxGroups = one.groups;
        grids = [{ id: "g1", row: one.offset, col: one.offset }];
        canvasOffset = one.offset;
    } else {
        const found = findGrids(cages);
        if (found instanceof Error) return found;
        grids = found;
    }
    const rowsN = list(data.cells).length;
    const colsN = list(list(data.cells)[0]).length;
    if (grids.length * N * N > LIMITS.cells) return new Error("too many cells");
    const boxIndex = new Map<CellId, number>();
    boxGroups.forEach((group, i) => group.forEach((id) => boxIndex.set(id, i)));
    const rulesText = typeof meta.rules === "string" ? meta.rules : "";
    const ruleKinds = lineKindsFromRules(rulesText);
    // A cage or a dot is only a killer cage or a Kropki dot if the rules text does not say otherwise. Cages can carry
    // a look-and-say label and dots can be sum dots with a cipher. Without rules text the usual meaning is kept.
    // A rule can change what a cell's value is ("friendly cells have value 1 more than their digit"). Sums and
    // differences then do not use the digits, and the importer does not model that.
    const valueShift =
        /\bvalues?\b[^.]*\b(more|less|greater|fewer|higher|lower) than (their|its|the|a) (digit|number)/i.test(
            rulesText,
        );
    const killerOk =
        !valueShift &&
        (!rulesText.trim() ||
            (!/look[- ]and[- ]say/i.test(rulesText) && /killer|cages?[^.]*\bsum|sum[^.]*\bcages?/i.test(rulesText)));
    const kropkiOk =
        !valueShift && (!rulesText.trim() || /\bkropki|\bconsecutive|\bratio\b|white dot|black dot/i.test(rulesText));
    const statedWhisper = /difference of at least (\d+)/i.exec(rulesText);
    // "Slow" thermometers may stay level.
    const slowThermo = /\bslow\b|non-?decreas|not decrease|remain the same|stay the same|may repeat along/i.test(
        rulesText,
    );
    const closeStated = /difference of at most (\d+)/i.exec(rulesText);
    const closeWhisperMax = closeStated ? Number(closeStated[1]) : undefined;
    const whisperMin = statedWhisper ? Number(statedWhisper[1]) : Math.ceil(N / 2);
    return {
        data,
        meta,
        warnings,
        warn,
        cages,
        single,
        grids,
        N,
        boxGroups,
        canvasOffset,
        rowsN,
        colsN,
        boxIndex,
        rulesText,
        ruleKinds,
        killerOk,
        kropkiOk,
        slowThermo,
        closeWhisperMax,
        whisperMin,
    };
};

/** Stage 2 of the SCL import. */
export const readCanvas = (c: Ctx0) => {
    const { meta, single, grids, N, canvasOffset, rowsN, colsN, boxIndex } = c;
    const gridCells = new Set<string>();
    const gridAt = new Map<string, number>();
    grids.forEach((g, gi) => {
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                gridCells.add(`${g.row + r},${g.col + c}`);
                gridAt.set(`${g.row + r},${g.col + c}`, gi);
            }
    });
    // Outside the sudoku, a ring of cells that hold a digit (clues, or digits to place): the cells where the stored
    // solution has a digit.
    const ringCells: Pt[] = [];
    if (canvasOffset > 0 && typeof meta.solution === "string" && meta.solution.length === rowsN * colsN) {
        for (let r = 0; r < rowsN; r++)
            for (let c = 0; c < colsN; c++) {
                const inner = r >= canvasOffset && r < canvasOffset + N && c >= canvasOffset && c < canvasOffset + N;
                const ch = meta.solution[r * colsN + c];
                if (!inner && /[1-9]/.test(ch) && Number(ch) <= N) {
                    ringCells.push([r, c]);
                    gridCells.add(`${r},${c}`);
                }
            }
    }
    const inGrid = (r: number, c: number) => gridCells.has(`${r},${c}`);
    const boxOf = (id: CellId): string => {
        if (single) return `0:${boxIndex.get(id) ?? "none"}`;
        const [r, c] = parseCell(id);
        const gi = gridAt.get(`${r},${c}`) ?? -1;
        const g = grids[gi];
        return g ? `${gi}:${Math.floor((r - g.row) / 3)}:${Math.floor((c - g.col) / 3)}` : "none";
    };
    const cellAtPoint = (r: number, c: number): CellId => cellId(Math.floor(r), Math.floor(c));
    /** A drawing that no rule explains is still drawn, so that the player sees it. */
    const drawn = (item: Record<string, unknown>, under: boolean): void => {
        const at = points([item.center])?.[0];
        const [width, height] = [num(item.width), num(item.height)];
        if (!at || width === undefined || height === undefined) return;
        const text = typeof item.text === "string" || typeof item.text === "number" ? String(item.text) : undefined;
        const [thickness, fontSize, opacity] = [num(item.thickness), num(item.fontSize), num(item.opacity)];
        objects.push(
            ...drawingObjects({
                at,
                width,
                height,
                rounded: item.rounded === true || (num(item.rounded) ?? 0) > 0,
                fill: normalizeColor(item.backgroundColor),
                border: normalizeColor(item.borderColor),
                borderWidth: thickness === undefined ? undefined : thickness / 64,
                text,
                textColor: normalizeColor(item.color),
                fontSize: fontSize === undefined ? undefined : fontSize / 64,
                opacity,
                under,
            }),
        );
    };
    const edgeCells = (r: number, c: number): [CellId, CellId] | undefined => {
        const rowEdge = Number.isInteger(r) && !Number.isInteger(c); // between a cell above and a cell below
        const colEdge = Number.isInteger(c) && !Number.isInteger(r);
        const a: Pt | undefined = rowEdge ? [r - 1, Math.floor(c)] : colEdge ? [Math.floor(r), c - 1] : undefined;
        const b: Pt | undefined = rowEdge ? [r, Math.floor(c)] : colEdge ? [Math.floor(r), c] : undefined;
        if (!a || !b || !inGrid(a[0], a[1]) || !inGrid(b[0], b[1])) return undefined;
        return [cellId(a[0], a[1]), cellId(b[0], b[1])];
    };

    const constraints: ConstraintSpec[] = [];
    const rules: ConstraintSpec[] = [];
    const objects: VisualObject[] = [];
    const rule = (name: string, expr: Expr) => rules.push({ rule: expr, name });

    const labelledCages: { cells: CellId[]; label: string }[] = [];
    const questionCages: CellId[][] = []; // cages whose sum is a "?"
    const hotCages: { cells: CellId[]; sum: number }[] = []; // cages that sum values of hot friendly cells
    const plainCages: CellId[][] = []; // cages with no label, when the rules do not describe killer sums
    const unlabelledCages: CellId[][] = [];
    return {
        gridCells,
        ringCells,
        inGrid,
        boxOf,
        cellAtPoint,
        drawn,
        edgeCells,
        constraints,
        rules,
        objects,
        rule,
        labelledCages,
        questionCages,
        hotCages,
        plainCages,
        unlabelledCages,
    };
};
