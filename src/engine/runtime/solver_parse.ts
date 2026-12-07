/** Finds the constraints that the propagators know: linear equations, skyscraper clues and digit tallies. */

import { createGeometry, type CellId } from "@/engine/runtime/geometry.ts";
import { isCall, type Expr } from "@/engine/runtime/expression.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

export interface Linear {
    /** The coefficient of each cell. The terms add up to `rhs`. */
    terms: ReadonlyMap<CellId, number>;
    rhs: number;
}

/** `visible(line) == clue`: the clue is a number, or the value of a cell. */
export interface Skyscraper {
    line: readonly CellId[];
    clue: number | CellId;
    /** The cells of the line cannot repeat a digit, so a search over them can skip repeats. */
    distinct: boolean;
}

/** `count(cells, == digit)` is one of a few numbers (an `or` of equations, or one equation). */
export interface Tally {
    cells: readonly CellId[];
    digit: number;
    allowed: readonly number[];
}

export interface Propagator {
    cells: readonly CellId[];
    expr: Expr;
    linear?: Linear;
    skyscraper?: Skyscraper;
    tally?: Tally;
}

/** One `count(cells, == digit) == k`, as the cells, the digit and k. */
const parseCountEquation = (expr: Expr, isCell: (c: string) => boolean) => {
    if (!isCall(expr) || expr[0] !== "==" || expr.length !== 3) return undefined;
    for (const [count, k] of [
        [expr[1], expr[2]],
        [expr[2], expr[1]],
    ]) {
        if (typeof k !== "number" || !isCall(count) || count[0] !== "count" || count.length !== 3) continue;
        const [, list, pred] = count;
        if (!isCall(list) || list[0] !== "cells" || !Array.isArray(list[1])) continue;
        if (!list[1].every((c) => typeof c === "string" && isCell(c))) continue;
        if (!isCall(pred) || pred[0] !== "==" || pred[1] !== "$" || typeof pred[2] !== "number") continue;
        return { cells: list[1] as string[], digit: pred[2], k };
    }
    return undefined;
};

const parseTally = (expr: Expr, isCell: (c: string) => boolean): Tally | undefined => {
    const parts = isCall(expr) && expr[0] === "or" ? expr.slice(1) : [expr];
    const parsed = parts.map((e) => parseCountEquation(e, isCell));
    const first = parsed[0];
    if (!first || parsed.some((p) => !p || p.digit !== first.digit || p.cells.join() !== first.cells.join()))
        return undefined;
    return { cells: first.cells, digit: first.digit, allowed: parsed.map((p) => (p as { k: number }).k) };
};

const parseSkyscraper = (expr: Expr, isCell: (c: string) => boolean): Omit<Skyscraper, "distinct"> | undefined => {
    if (!isCall(expr) || expr[0] !== "==" || expr.length !== 3) return undefined;
    for (const [seen, other] of [
        [expr[1], expr[2]],
        [expr[2], expr[1]],
    ]) {
        if (!isCall(seen) || seen[0] !== "visible" || seen.length !== 2) continue;
        const inner = seen[1];
        if (!isCall(inner) || inner[0] !== "cells" || !Array.isArray(inner[1])) continue;
        const line = inner[1];
        if (!line.every((c) => typeof c === "string" && isCell(c))) continue;
        if (typeof other === "number") return { line: line as string[], clue: other };
        if (isCall(other) && other[0] === "value" && typeof other[1] === "string" && isCell(other[1]))
            return { line: line as string[], clue: other[1] };
    }
    return undefined;
};

type Side = { terms: Map<CellId, number>; k: number };

/** A side of an equation that is a number, a cell, a sum of cells, or the sum or difference of those. */
const parseSide = (expr: Expr, isCell: (c: string) => boolean): Side | undefined => {
    if (typeof expr === "number") return { terms: new Map(), k: expr };
    if (!isCall(expr)) return undefined;
    const [head, ...args] = expr;
    if (head === "value" && args.length === 1 && typeof args[0] === "string" && isCell(args[0]))
        return { terms: new Map([[args[0], 1]]), k: 0 };
    if (head === "sum" && args.length === 1) {
        const inner = args[0];
        if (!isCall(inner) || inner[0] !== "cells" || inner.length !== 2) return undefined;
        const list = inner[1];
        if (!Array.isArray(list) || !list.every((c) => typeof c === "string" && isCell(c))) return undefined;
        const terms = new Map<CellId, number>();
        for (const c of list as string[]) terms.set(c, (terms.get(c) ?? 0) + 1);
        return { terms, k: 0 };
    }
    if ((head === "+" || head === "-") && args.length === 2) {
        const a = parseSide(args[0], isCell);
        const b = parseSide(args[1], isCell);
        if (!a || !b) return undefined;
        const sign = head === "+" ? 1 : -1;
        const terms = new Map(a.terms);
        for (const [c, k] of b.terms) terms.set(c, (terms.get(c) ?? 0) + sign * k);
        return { terms, k: a.k + sign * b.k };
    }
    return undefined;
};

const parseLinear = (expr: Expr, isCell: (c: string) => boolean): Linear | undefined => {
    if (!isCall(expr) || expr[0] !== "==" || expr.length !== 3) return undefined;
    const left = parseSide(expr[1], isCell);
    const right = parseSide(expr[2], isCell);
    if (!left || !right) return undefined;
    const terms = new Map(left.terms);
    for (const [c, k] of right.terms) terms.set(c, (terms.get(c) ?? 0) - k);
    for (const [c, k] of terms) if (k === 0) terms.delete(c);
    return { terms, rhs: right.k - left.k };
};

export const buildPropagators = (
    puzzle: CompiledPuzzle,
    isSimple: (expr: Expr) => boolean,
): { all: Propagator[]; byCell: Map<CellId, number[]> } => {
    const geometry = createGeometry(puzzle.geometry);
    const all: Propagator[] = [];
    const byCell = new Map<CellId, number[]>();
    const groups = puzzle.constraints.filter((c) => isSimple(c.expr)).map((c) => new Set(c.cells));
    for (const c of puzzle.constraints) {
        if (isSimple(c.expr)) continue;
        const isCell = (cell: string) => geometry.has(cell);
        const linear = parseLinear(c.expr, isCell);
        const tally = linear ? undefined : parseTally(c.expr, isCell);
        const parsed = linear || tally ? undefined : parseSkyscraper(c.expr, isCell);
        const skyscraper = parsed && {
            ...parsed,
            distinct: groups.some((g) => parsed.line.every((cell) => g.has(cell))),
        };
        const cells = [...new Set(c.cells)];
        const index = all.length;
        all.push({ cells, expr: c.expr, linear, skyscraper, tally });
        for (const cell of cells) {
            const list = byCell.get(cell);
            if (list) list.push(index);
            else byCell.set(cell, [index]);
        }
    }
    return { all, byCell };
};
