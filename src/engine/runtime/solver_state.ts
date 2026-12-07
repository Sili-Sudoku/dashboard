/** The state of one solve, and the legality check of a value. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { evaluateIncremental, type EvaluationResult, type ValueLookup } from "@/engine/runtime/evaluate.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import { buildPropagators } from "@/engine/runtime/solver_propagate.ts";
import { cheapConflict, type Classification } from "@/engine/runtime/solver_classify.ts";

export interface SearchState {
    readonly puzzle: CompiledPuzzle;
    readonly board: Map<CellId, number>;
    readonly lookup: ValueLookup;
    readonly classification: Classification;
    readonly propagators: ReturnType<typeof buildPropagators>;
    readonly maxProbes: number;
    readonly deadline: number;
    probes: number;
    truncated: boolean;
    lastYield: number;
}

/** Each oracle call goes through here, so the budgets limit the wall-clock work. */
export const probe = (
    state: SearchState,
    baseline: EvaluationResult,
    changed: readonly CellId[],
): EvaluationResult | undefined => {
    if (state.truncated) return undefined;
    state.probes++;
    if (state.probes > state.maxProbes || performance.now() > state.deadline) {
        state.truncated = true;
        return undefined;
    }
    return evaluateIncremental(state.puzzle, state.lookup, baseline, changed, { skipInfeasibilitySearch: true });
};

/**
 * Tests if `cell = value` is legal on top of the current board.
 * It does the cheap direct check first. This check is always correct for plain allDifferent groups.
 * It uses the generic oracle only if a constraint that is not a plain allDifferent touches `cell`.
 * `baseline` is the evaluation that the oracle updates incrementally, if it is necessary.
 * The returned `next` has a meaning only when `legal` is true.
 * When the solver does not use the oracle, `next` is equal to `baseline`.
 */
export const checkLegal = (
    state: SearchState,
    cell: CellId,
    value: number,
    baseline: EvaluationResult,
): { legal: boolean; next: EvaluationResult } => {
    if (cheapConflict(cell, value, state.board, state.classification.groupsByCell)) {
        return { legal: false, next: baseline };
    }
    if (!state.classification.hasComplex.has(cell)) {
        return { legal: true, next: baseline };
    }
    const trial = probe(state, baseline, [cell]);
    if (!trial) return { legal: false, next: baseline };
    return { legal: trial.status !== "invalid", next: trial };
};

/**
 * A cell in the map is still open. Its value is its current candidate list.
 * The search changes the map in place and logs each changed entry in `undoLog`, then restores from it on
 * backtrack. Copying the map at every node cost O(open cells) even when the node touched few cells:
 * on a 25x25 board the copies used the whole budget. Now a node costs its actual fan-out.
 */
export type Domains = Map<CellId, readonly number[]>;
export type UndoLog = (readonly [CellId, readonly number[]])[];
