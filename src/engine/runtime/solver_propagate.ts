/**
 * Propagation for the constraints that are not plain allDifferent. The solver's oracle only says "violated" once a
 * constraint has no open cell left, so a sum of four cells is checked only after all four are placed. These
 * propagators look at the candidate domains instead and remove values that cannot be part of any solution:
 *
 * - `linear`: an equation of sums and single cells (`sum(cells) == 23`, `sum(a) == sum(b)`, arrows). Bounds
 *   reasoning, so it costs time in the number of cells, not in the values.
 * - `enumerate`: any other constraint with few enough open cells. It tries the combinations of the domains and
 *   keeps the values that appear in a combination that the expression does not reject.
 *
 * Both only remove values that cannot appear in a solution, so they never change what the search finds.
 */

import { evalExpr } from "@/engine/runtime/operators.ts";
import { createGeometry, type CellId } from "@/engine/runtime/geometry.ts";
import { isCall, type EvalContext, type Expr } from "@/engine/runtime/expression.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

export type Domains = Map<CellId, readonly number[]>;
export type UndoLog = (readonly [CellId, readonly number[]])[];

/** The most combinations that `enumerate` is willing to look at in one run. */
const MAX_COMBINATIONS = 1200;

interface Linear {
    /** The coefficient of each cell. The terms add up to `rhs`. */
    terms: ReadonlyMap<CellId, number>;
    rhs: number;
}

/** `visible(line) == clue`: the clue is a number, or the value of a cell. */
interface Skyscraper {
    line: readonly CellId[];
    clue: number | CellId;
    /** The cells of the line cannot repeat a digit, so a search over them can skip repeats. */
    distinct: boolean;
}

/** `count(cells, == digit)` is one of a few numbers (an `or` of equations, or one equation). */
interface Tally {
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

interface Run {
    puzzle: CompiledPuzzle;
    board: ReadonlyMap<CellId, number>;
    domains: Domains;
    undoLog: UndoLog;
    ctx: EvalContext;
    trial: Map<CellId, number>;
}

const narrow = (run: Run, cell: CellId, kept: number[]): boolean => {
    const current = run.domains.get(cell) as readonly number[];
    if (kept.length === 0) return false;
    if (kept.length !== current.length) {
        run.undoLog.push([cell, current]);
        run.domains.set(cell, kept);
    }
    return true;
};

/** Bounds reasoning on one equation. False at a dead end. */
const runLinear = (run: Run, linear: Linear): boolean => {
    const bounds: { cell: CellId; coef: number; lo: number; hi: number; open: boolean }[] = [];
    let totalLo = 0;
    let totalHi = 0;
    for (const [cell, coef] of linear.terms) {
        const fixed = run.board.get(cell);
        const domain = fixed !== undefined ? [fixed] : run.domains.get(cell);
        if (!domain || domain.length === 0) return true; // not a cell the search knows: no opinion
        let min = Infinity;
        let max = -Infinity;
        for (const v of domain) {
            if (v < min) min = v;
            if (v > max) max = v;
        }
        const lo = coef > 0 ? coef * min : coef * max;
        const hi = coef > 0 ? coef * max : coef * min;
        bounds.push({ cell, coef, lo, hi, open: fixed === undefined });
        totalLo += lo;
        totalHi += hi;
    }
    if (totalLo > linear.rhs || totalHi < linear.rhs) return false;
    for (const b of bounds) {
        if (!b.open) continue;
        const low = linear.rhs - (totalHi - b.hi);
        const high = linear.rhs - (totalLo - b.lo);
        if (low <= b.lo && high >= b.hi) continue;
        const current = run.domains.get(b.cell) as readonly number[];
        const kept = current.filter((v) => b.coef * v >= low && b.coef * v <= high);
        if (!narrow(run, b.cell, kept)) return false;
    }
    return true;
};

/** The most positions that a skyscraper search visits in one run. */
const MAX_SKYSCRAPER_NODES = 30000;

/**
 * A skyscraper clue: tries the digits that the cells of the line can still take, one cell at a time from the clue,
 * and keeps the values (of the cells, and of the clue) that some line with that many visible cells can use.
 */
const runSkyscraper = (run: Run, sky: Skyscraper): boolean => {
    const domain = (cell: CellId): readonly number[] | undefined => {
        const fixed = run.board.get(cell);
        return fixed !== undefined ? [fixed] : run.domains.get(cell);
    };
    const options = sky.line.map(domain);
    if (options.some((o) => o === undefined)) return true;
    const clueOptions = typeof sky.clue === "number" ? [sky.clue] : domain(sky.clue);
    if (!clueOptions) return true;
    const n = sky.line.length;
    const wanted = new Set(clueOptions);
    const lo = Math.min(...clueOptions);
    const hi = Math.max(...clueOptions);
    const cellSupport = sky.line.map(() => new Set<number>());
    const clueSupport = new Set<number>();
    const chosen: number[] = new Array<number>(n);
    let nodes = 0;
    let aborted = false;
    const walk = (i: number, tallest: number, seen: number): void => {
        if (aborted) return;
        if (++nodes > MAX_SKYSCRAPER_NODES) {
            aborted = true;
            return;
        }
        if (seen > hi || seen + (n - i) < lo) return;
        if (i === n) {
            if (!wanted.has(seen)) return;
            clueSupport.add(seen);
            chosen.forEach((v, k) => cellSupport[k].add(v));
            return;
        }
        for (const v of options[i] as readonly number[]) {
            if (sky.distinct && chosen.slice(0, i).includes(v)) continue;
            chosen[i] = v;
            walk(i + 1, Math.max(tallest, v), v > tallest ? seen + 1 : seen);
        }
    };
    walk(0, -Infinity, 0);
    if (aborted) return true;
    for (let k = 0; k < n; k++) {
        if (run.board.has(sky.line[k])) {
            if (!cellSupport[k].has(run.board.get(sky.line[k]) as number)) return false;
            continue;
        }
        const current = run.domains.get(sky.line[k]) as readonly number[];
        if (
            !narrow(
                run,
                sky.line[k],
                current.filter((v) => cellSupport[k].has(v)),
            )
        )
            return false;
    }
    if (typeof sky.clue === "string" && !run.board.has(sky.clue)) {
        const current = run.domains.get(sky.clue) as readonly number[];
        if (
            !narrow(
                run,
                sky.clue,
                current.filter((v) => clueSupport.has(v)),
            )
        )
            return false;
    } else if (clueSupport.size === 0) return false;
    return true;
};

/** How many cells hold the digit must be one of the allowed numbers. False at a dead end. */
const runTally = (run: Run, tally: Tally): boolean => {
    let fixed = 0;
    const open: CellId[] = [];
    for (const c of tally.cells) {
        const placed = run.board.get(c);
        if (placed !== undefined) {
            if (placed === tally.digit) fixed++;
            continue;
        }
        const domain = run.domains.get(c);
        if (!domain || !domain.includes(tally.digit)) continue;
        if (domain.length === 1) fixed++;
        else open.push(c);
    }
    const reachable = tally.allowed.filter((k) => k >= fixed && k <= fixed + open.length);
    if (reachable.length === 0) return false;
    // No more is allowed than is there: nobody else may hold the digit. No fewer: everybody who can must.
    const [lowest, highest] = [Math.min(...reachable), Math.max(...reachable)];
    if (highest === fixed)
        for (const c of open) {
            const current = run.domains.get(c) as readonly number[];
            if (
                !narrow(
                    run,
                    c,
                    current.filter((v) => v !== tally.digit),
                )
            )
                return false;
        }
    else if (lowest === fixed + open.length) for (const c of open) if (!narrow(run, c, [tally.digit])) return false;
    return true;
};

/** Tries the combinations of the open cells. Values that no accepted combination uses are removed. */
const runEnumerate = (run: Run, p: Propagator): boolean => {
    const open = p.cells.filter((c) => !run.board.has(c) && run.domains.has(c));
    if (open.length === 0) return true;
    let size = 1;
    for (const c of open) {
        size *= (run.domains.get(c) as readonly number[]).length;
        if (size > MAX_COMBINATIONS) return true;
    }
    const supported = open.map(() => new Set<number>());
    const { trial } = run;
    let failed = false;
    const walk = (i: number): void => {
        if (failed) return;
        let verdict: boolean | "unknown";
        try {
            const v = evalExpr(p.expr, run.ctx);
            verdict = v.t === "bool" ? v.v : "unknown";
        } catch {
            failed = true;
            return;
        }
        if (verdict === false) return;
        if (i === open.length) {
            open.forEach((c, k) => supported[k].add(trial.get(c) as number));
            return;
        }
        for (const v of run.domains.get(open[i]) as readonly number[]) {
            trial.set(open[i], v);
            walk(i + 1);
        }
        trial.delete(open[i]);
    };
    walk(0);
    trial.clear();
    if (failed) return true;
    for (let k = 0; k < open.length; k++) {
        const current = run.domains.get(open[k]) as readonly number[];
        if (
            !narrow(
                run,
                open[k],
                current.filter((v) => supported[k].has(v)),
            )
        )
            return false;
    }
    return true;
};

/**
 * Runs the propagators of the cells that changed, and again for the cells that each run narrows, until nothing
 * changes. `seed` are the cells whose domain or value just changed. Returns false at a dead end.
 */
export const propagate = (
    puzzle: CompiledPuzzle,
    props: { all: Propagator[]; byCell: Map<CellId, number[]> },
    board: ReadonlyMap<CellId, number>,
    domains: Domains,
    undoLog: UndoLog,
    seed: Iterable<CellId>,
): boolean => {
    const trial = new Map<CellId, number>();
    const ctx: EvalContext = {
        geometry: createGeometry(puzzle.geometry),
        regions: puzzle.regions,
        domain: puzzle.domain,
        valueOf: (cell) => trial.get(cell) ?? board.get(cell) ?? null,
    };
    const run: Run = { puzzle, board, domains, undoLog, ctx, trial };
    const queue: number[] = [];
    const queued = new Set<number>();
    const enqueue = (cell: CellId) => {
        for (const i of props.byCell.get(cell) ?? []) {
            if (!queued.has(i)) {
                queued.add(i);
                queue.push(i);
            }
        }
    };
    for (const cell of seed) enqueue(cell);
    let cursor = undoLog.length;
    for (let head = 0; head < queue.length; head++) {
        const i = queue[head];
        queued.delete(i);
        const p = props.all[i];
        const ok = p.linear
            ? runLinear(run, p.linear)
            : p.skyscraper
              ? runSkyscraper(run, p.skyscraper)
              : p.tally
                ? runTally(run, p.tally)
                : runEnumerate(run, p);
        if (!ok) return false;
        for (; cursor < undoLog.length; cursor++) enqueue(undoLog[cursor][0]);
    }
    return true;
};
