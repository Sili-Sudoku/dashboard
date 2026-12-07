/** The shared state of one propagation run, and the narrowing of one cell domain. */

import { type CellId } from "@/engine/runtime/geometry.ts";
import { type EvalContext } from "@/engine/runtime/expression.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

export type Domains = Map<CellId, readonly number[]>;
export type UndoLog = (readonly [CellId, readonly number[]])[];

export interface Run {
    puzzle: CompiledPuzzle;
    board: ReadonlyMap<CellId, number>;
    domains: Domains;
    undoLog: UndoLog;
    ctx: EvalContext;
    trial: Map<CellId, number>;
}

export const narrow = (run: Run, cell: CellId, kept: number[]): boolean => {
    const current = run.domains.get(cell) as readonly number[];
    if (kept.length === 0) return false;
    if (kept.length !== current.length) {
        run.undoLog.push([cell, current]);
        run.domains.set(cell, kept);
    }
    return true;
};
