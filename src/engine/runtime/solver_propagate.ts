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
import { type EvalContext } from "@/engine/runtime/expression.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import { narrow, type Run, type Domains, type UndoLog } from "@/engine/runtime/solver_run.ts";
import { buildPropagators, type Linear, type Propagator, type Tally } from "@/engine/runtime/solver_parse.ts";
import { runSkyscraper } from "@/engine/runtime/solver_skyscraper.ts";

export { buildPropagators };
export type { Domains, UndoLog, Propagator };

/** The most combinations that `enumerate` is willing to look at in one run. */
const MAX_COMBINATIONS = 1200;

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
