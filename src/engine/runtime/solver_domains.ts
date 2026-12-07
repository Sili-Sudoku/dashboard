/** Forward checking, hidden singles and the settle loop over the open cell domains. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { type EvaluationResult } from "@/engine/runtime/evaluate.ts";
import { propagate } from "@/engine/runtime/solver_propagate.ts";
import { checkLegal, type Domains, type SearchState, type UndoLog } from "@/engine/runtime/solver_state.ts";

/**
 * Forward checking. The `changed` cells were just fixed on top of `board`, and `baseline` is the evaluation
 * after that. This narrows, in place, the candidate domains of their open constraint neighbors with `checkLegal`
 * (cheap for plain allDifferent, the oracle only for genuine variant constraints).
 * It appends each previous domain to `undoLog` for exact restore on backtrack.
 * It returns false if a neighbor's domain becomes empty (a dead branch) or the budget ends.
 */
export const narrowNeighbors = (
    state: SearchState,
    changed: readonly CellId[],
    domains: Domains,
    baseline: EvaluationResult,
    undoLog: UndoLog,
): boolean => {
    const toCheck = new Set<CellId>();
    for (const cell of changed) {
        for (const n of state.classification.neighbors.get(cell) ?? []) {
            if (domains.has(n)) toCheck.add(n);
        }
    }

    for (const other of toCheck) {
        const current = domains.get(other)!;
        const kept: number[] = [];
        for (const value of current) {
            state.board.set(other, value);
            const { legal } = checkLegal(state, other, value, baseline);
            if (legal) kept.push(value);
            if (state.truncated) {
                state.board.delete(other);
                return false;
            }
        }
        state.board.delete(other);
        if (kept.length === 0) return false;
        if (kept.length !== current.length) {
            undoLog.push([other, current]);
            domains.set(other, kept);
        }
    }
    return true;
};

/**
 * Hidden singles. In a group where every value has to appear, a value that fits in no open cell means a dead end,
 * and a value that fits in one open cell fixes that cell. The domains are narrowed in place and logged in `undoLog`.
 * It returns false at a dead end.
 */
export const hiddenSingles = (state: SearchState, domains: Domains, undoLog: UndoLog): boolean => {
    const values = state.puzzle.domain;
    let changed = true;
    while (changed) {
        changed = false;
        for (const group of state.classification.fullGroups) {
            const placed = new Set<number>();
            for (const cell of group) {
                const v = state.board.get(cell);
                if (v !== undefined) placed.add(v);
            }
            for (const value of values) {
                if (placed.has(value)) continue;
                let holder: CellId | undefined;
                let holders = 0;
                for (const cell of group) {
                    if (domains.get(cell)?.includes(value)) {
                        holder = cell;
                        holders++;
                        if (holders > 1) break;
                    }
                }
                if (holders === 0) return false;
                if (holders === 1 && holder !== undefined) {
                    const current = domains.get(holder) as readonly number[];
                    if (current.length > 1) {
                        undoLog.push([holder, current]);
                        domains.set(holder, [value]);
                        changed = true;
                    }
                }
            }
        }
    }
    return true;
};

/** Hidden singles and the propagators, until neither narrows anything more. False at a dead end. */
export const settle = (state: SearchState, domains: Domains, undoLog: UndoLog, seed: readonly CellId[]): boolean => {
    let from = 0;
    let cells: Iterable<CellId> = seed;
    for (;;) {
        if (!hiddenSingles(state, domains, undoLog)) return false;
        const before = undoLog.length;
        const changed = [...cells, ...undoLog.slice(from).map(([c]) => c)];
        from = before;
        if (!propagate(state.puzzle, state.propagators, state.board, domains, undoLog, changed)) return false;
        if (undoLog.length === before) return true;
        cells = [];
    }
};
