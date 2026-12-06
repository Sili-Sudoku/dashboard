/** The state of a session, and the three helpers that tell subscribers and the evaluation cache. */

import type { CellId, Geometry } from "@/engine/runtime/geometry.ts";
import { createGeometry } from "@/engine/runtime/geometry.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import type { EvaluationResult } from "@/engine/runtime/evaluate.ts";
import { UndoStack } from "@/engine/runtime/undo_stack.ts";
import type { CellState, InputMode } from "@/engine/runtime/session_types.ts";
import { EMPTY_PEN, type PenState } from "@/engine/runtime/pen.ts";

/**
 * One undo/redo step. Single-cell edits (typing, notes, erase) are frequent, so they are a `patch`:
 * the prior state of the changed cells only, not the whole board.
 * `undefined` means the cell had no entry. Restore it by deleting the entry, not by setting an empty
 * `CellState` (the same cleanup as in `erase()`).
 * `reset` and `loadProgress` replace the whole board. They are rare and already O(board size),
 * so a `full` snapshot is the simplest.
 */
export type HistoryEntry =
    | { kind: "patch"; patch: ReadonlyMap<CellId, CellState | undefined> }
    | { kind: "pen"; pen: PenState }
    | { kind: "full"; snapshot: string };

/** The data of one session. It has no logic. The `session_*.ts` files hold the functions that change it. */
export interface SessionState {
    readonly puzzle: CompiledPuzzle;
    readonly geometry: Geometry;
    inputMode: InputMode;
    /** Opt-in: when the cursor leaves a cell, flag the cell if its centre notes do not include the solution digit. */
    checkNotesOnLeave: boolean;
    board: Map<CellId, CellState>;
    /** The pen layer: the lines and X/O marks of the player. It is outside the puzzle and its evaluation. */
    pen: PenState;
    history: UndoStack<HistoryEntry>;
    selection: Set<CellId>;
    cursor: CellId | null;
    /** The cell whose digit the player asked to see everywhere (double-click). Moving the cursor off it clears the highlight. */
    matchCell: CellId | null;
    flaggedCells: Set<CellId>;
    /** Cells flagged by `checkAgainstSolution` as holding a placed value that does not match the solution. */
    incorrectCells: Set<CellId>;
    /** True when `checkAgainstSolution` found a mistake but did not reveal it yet. Any board edit disarms it. */
    checkArmed: boolean;
    readonly listeners: Set<() => void>;
    cachedEvaluation: EvaluationResult | null;
    /** Cells whose value changed since the last computation of `cachedEvaluation`. */
    dirtyCells: Set<CellId>;
    revisionCount: number;
    /** The value of a cell: the given, or the entry of the player. It keeps one identity for the whole session. */
    readonly valueOf: (cell: CellId) => number | null;
}

export const createSessionState = (puzzle: CompiledPuzzle): SessionState => {
    const geometry = createGeometry(puzzle.geometry);
    const session: SessionState = {
        puzzle,
        geometry,
        inputMode: "digit",
        checkNotesOnLeave: false,
        board: new Map(),
        pen: EMPTY_PEN,
        history: new UndoStack<HistoryEntry>(),
        selection: new Set(),
        cursor: geometry.cells[0] ?? null,
        matchCell: null,
        flaggedCells: new Set(),
        incorrectCells: new Set(),
        checkArmed: false,
        listeners: new Set(),
        cachedEvaluation: null,
        dirtyCells: new Set(),
        revisionCount: 0,
        valueOf: (cell) => {
            const given = puzzle.givens[cell];
            if (given !== undefined) return given;
            return session.board.get(cell)?.value ?? null;
        },
    };
    return session;
};

/** Tells the subscribers that the session changed, and raises the revision. */
export const emit = (session: SessionState): void => {
    session.revisionCount++;
    for (const listener of session.listeners) listener();
};

/** Marks cells as needing re-evaluation. The next read evaluates them, lazily and incrementally. */
export const markDirty = (session: SessionState, cells: Iterable<CellId>): void => {
    for (const cell of cells) session.dirtyCells.add(cell);
};

/** Forces a full re-evaluation on the next read. Use it for edits that are too large to diff cheaply. */
export const invalidateEvaluation = (session: SessionState): void => {
    session.cachedEvaluation = null;
    session.dirtyCells.clear();
};
