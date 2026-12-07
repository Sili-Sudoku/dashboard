/**
 * Existence and uniqueness solver: backtracking search over any compiled puzzle.
 * `evaluate.ts` is the oracle for constraint legality, with one exception (below).
 *
 * Why forward checking with a cheap direct check: large Sudoku-shaped boards need lookahead to avoid dead ends,
 * and the lookahead must cost less than it saves. Measured on a 25x25 board:
 *   - Lookahead through the generic oracle only: thousands of oracle calls per assignment. Too slow.
 *   - Plain backtracking, with or without a cheap check: the tree grows too large
 *     (a row-major fill of an empty 25x25 filled 45 of 625 cells in 3 seconds).
 *
 * A plain `allDifferent` over a region is the common rule. A value is legal if no filled peer has it.
 * `isSimpleAllDifferent` finds this shape, and the solver checks it directly with no expression evaluation.
 * Every other shape (thermometers, cages, whisper lines, bespoke rules) goes through the oracle.
 * This is the only place in the file that knows what an operator means.
 *
 * The search stops at a second solution. It has a budget of oracle calls and of wall-clock time,
 * and the time check is in the search loop itself. If a budget runs out, the result is "unknown", not a guess.
 *
 * Out of scope: difficulty rating, and solving with human techniques only.
 */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { createGeometry } from "@/engine/runtime/geometry.ts";
import { evaluate, type EvaluationResult, type ValueLookup } from "@/engine/runtime/evaluate.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import { buildPropagators } from "@/engine/runtime/solver_propagate.ts";
import { classify, isSimpleAllDifferent } from "@/engine/runtime/solver_classify.ts";
import { checkLegal, type Domains, type SearchState, type UndoLog } from "@/engine/runtime/solver_state.ts";
import { narrowNeighbors, settle } from "@/engine/runtime/solver_domains.ts";

export interface SolveOptions {
    /** Oracle-call budget. If the search exceeds it, the result is "unknown". */
    maxProbes?: number;
    /** Wall-clock budget in milliseconds. This is the real limit, because the cost of a probe is not uniform. */
    maxMs?: number;
}

export type SolveStatus = "unique" | "multiple" | "none" | "unknown";

export interface SolveResult {
    status: SolveStatus;
    /** The first solution found, if the search found at least one. */
    solution?: Readonly<Record<CellId, number>>;
    /** Number of oracle (evaluateIncremental) calls, for diagnostics and tests. */
    probes: number;
}

const DEFAULT_MAX_PROBES = 2_000_000;
const DEFAULT_MAX_MS = 2_000;
/**
 * The longest time the search can run before it gives control back to the event loop.
 * The recursive search has no awaits of its own.
 * Without this limit, a solve of several seconds (within the normal budget) would freeze the calling page.
 * The value is below one frame (about 16ms), so the page stays responsive to input and repaints
 * while a solve runs in the background.
 */
const YIELD_INTERVAL_MS = 12;

/** Uses the Scheduler API `yield()` where available. It resumes as a normal-priority task
 *  and has no minimum delay enforced by the browser. Otherwise it uses a `setTimeout` macrotask. */
const yieldToEventLoop = (): Promise<void> => {
    const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (scheduler?.yield) return scheduler.yield();
    return new Promise((resolve) => setTimeout(resolve, 0));
};
const search = async (
    state: SearchState,
    domains: Domains,
    previous: EvaluationResult,
    onSolution: () => boolean,
): Promise<void> => {
    if (state.truncated) return;
    // This check is unconditional and not only inside `probe()`.
    // A puzzle that has only plain allDifferent rules never calls the oracle,
    // so no other check would limit the wall-clock time.
    const t = performance.now();
    if (t > state.deadline) {
        state.truncated = true;
        return;
    }
    if (t - state.lastYield > YIELD_INTERVAL_MS) {
        await yieldToEventLoop();
        state.lastYield = performance.now();
        if (state.lastYield > state.deadline) {
            state.truncated = true;
            return;
        }
    }

    if (domains.size === 0) {
        if (onSolution()) state.truncated = true; // The caller signals "stop": it has enough solutions.
        return;
    }

    let cell: CellId | undefined;
    let candidates: readonly number[] | undefined;
    for (const [c, vals] of domains) {
        if (!candidates || vals.length < candidates.length) {
            cell = c;
            candidates = vals;
            if (vals.length <= 1) break;
        }
    }
    if (!cell || !candidates) return;

    domains.delete(cell); // Remove the cell from the "open" set while the search branches on it.

    for (const value of candidates) {
        state.board.set(cell, value);
        const { legal, next: trial } = checkLegal(state, cell, value, previous);
        if (legal) {
            const undoLog: UndoLog = [];
            if (narrowNeighbors(state, [cell], domains, trial, undoLog) && settle(state, domains, undoLog, [cell])) {
                await search(state, domains, trial, onSolution);
            }
            for (let i = undoLog.length - 1; i >= 0; i--) domains.set(undoLog[i][0], undoLog[i][1]);
        }
        state.board.delete(cell);
        if (state.truncated) break;
    }

    domains.set(cell, candidates); // Put the cell back in the "open" set for the remaining candidates of the caller.
};

/**
 * Async, because the search yields to the event loop at intervals (see `YIELD_INTERVAL_MS`).
 * This stops a solve of several seconds from freezing the calling page.
 * To await this function is to wait for a background task. It does not block.
 */
export const solve = async (puzzle: CompiledPuzzle, options: SolveOptions = {}): Promise<SolveResult> => {
    const geometry = createGeometry(puzzle.geometry);
    const board = new Map<CellId, number>(Object.entries(puzzle.givens));
    const lookup: ValueLookup = (cell) => board.get(cell) ?? null;

    const state: SearchState = {
        puzzle,
        board,
        lookup,
        classification: classify(puzzle),
        propagators: buildPropagators(puzzle, isSimpleAllDifferent),
        maxProbes: options.maxProbes ?? DEFAULT_MAX_PROBES,
        deadline: performance.now() + (options.maxMs ?? DEFAULT_MAX_MS),
        probes: 0,
        truncated: false,
        lastYield: performance.now(),
    };

    const initialEval = evaluate(puzzle, lookup);
    if (initialEval.status === "invalid") return { status: "none", probes: 0 };

    const domains: Domains = new Map(
        geometry.cells.filter((c) => !board.has(c)).map((c) => [c, puzzle.domain] as const),
    );
    const seedUndo: UndoLog = [];
    const seeded = narrowNeighbors(state, [...board.keys()], domains, initialEval, seedUndo);
    if (state.truncated) return { status: "unknown", probes: state.probes };
    if (!seeded) return { status: "none", probes: state.probes };
    if (!settle(state, domains, seedUndo, [...board.keys()])) return { status: "none", probes: state.probes };

    let solutionCount = 0;
    let solution: Record<CellId, number> | undefined;
    await search(state, domains, initialEval, () => {
        solutionCount++;
        if (!solution) solution = Object.fromEntries(board);
        return solutionCount >= 2;
    });

    if (solutionCount === 0) return { status: state.truncated ? "unknown" : "none", probes: state.probes };
    if (solutionCount === 1) return { status: state.truncated ? "unknown" : "unique", solution, probes: state.probes };
    return { status: "multiple", solution, probes: state.probes };
};
