/** Undo, redo, reset and the storage of progress. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { hiddenCells } from "@/engine/runtime/fog.ts";
import { boardToProgress, progressEntryToState } from "@/engine/runtime/cell_state.ts";
import type { CellState, ProgressSnapshot } from "@/engine/runtime/session_types.ts";
import { EMPTY_PEN, isPenEmpty, type PenState } from "@/engine/runtime/pen.ts";
import type { SessionState, HistoryEntry } from "@/engine/runtime/session_state.ts";
import { emit, markDirty, invalidateEvaluation } from "@/engine/runtime/session_state.ts";
import { isGiven } from "@/engine/runtime/session_reads.ts";

export function undo(session: SessionState): void {
    if (!session.history.undo((entry) => applyEntry(session, entry))) return;
    session.flaggedCells.clear();
    session.incorrectCells.clear();
    session.checkArmed = false;
    emit(session);
}

export function redo(session: SessionState): void {
    if (!session.history.redo((entry) => applyEntry(session, entry))) return;
    session.flaggedCells.clear();
    session.incorrectCells.clear();
    session.checkArmed = false;
    emit(session);
}

export function reset(session: SessionState): void {
    if (session.board.size === 0 && isPenEmpty(session.pen)) return;
    pushFullSnapshot(session);
    session.board.clear();
    session.pen = EMPTY_PEN;
    session.flaggedCells.clear();
    session.incorrectCells.clear();
    session.checkArmed = false;
    invalidateEvaluation(session);
    emit(session);
}

export function toProgress(session: SessionState): ProgressSnapshot {
    return boardToProgress(session.board);
}

export function loadProgress(session: SessionState, snapshot: ProgressSnapshot): void {
    pushFullSnapshot(session);
    applyProgress(session, snapshot);
    session.flaggedCells.clear();
    session.incorrectCells.clear();
    session.checkArmed = false;
    invalidateEvaluation(session);
    emit(session);
}

export function applyProgress(session: SessionState, snapshot: ProgressSnapshot): void {
    session.board.clear();
    const setEntry = (cell: CellId, entry: ProgressSnapshot[CellId]): void => {
        const state = progressEntryToState(entry, session.puzzle.domain);
        if (state) session.board.set(cell, state);
    };

    const entries = Object.entries(snapshot).filter(([cell]) => session.geometry.has(cell));
    for (const [cell, entry] of entries) {
        if (!isGiven(session, cell)) setEntry(cell, entry);
        // A visible given keeps only its colour marks. Its value is the clue itself.
        else setEntry(cell, { colors: entry.colors });
    }
    // The saved guess of a given matters only if fog still hid the given when the code saved it.
    // Restore it in the same way that `targets()` allows its entry.
    // Do this after the pass above.
    // The reveal rule uses only the real board and given values.
    // It never uses the entry of a given cell, which is not restored yet.
    const hidden = hiddenCells(session.puzzle, session.valueOf);
    for (const [cell, entry] of entries) {
        if (isGiven(session, cell) && hidden.has(cell)) setEntry(cell, entry);
    }
}

/** Records only the *current* (pre-edit) state of the given cells as the undo step. */
export function pushPatch(session: SessionState, cells: readonly CellId[]): void {
    const patch = new Map<CellId, CellState | undefined>();
    for (const cell of cells) patch.set(cell, session.board.get(cell));
    pushEntry(session, { kind: "patch", patch });
}

function pushFullSnapshot(session: SessionState): void {
    pushEntry(session, { kind: "full", snapshot: serializeBoard(session) });
}

export function pushEntry(session: SessionState, entry: HistoryEntry): void {
    session.history.push(entry);
}

/**
 * Applies a history entry (in either direction).
 * Undo and redo are the same operation on opposite stacks.
 * It returns the inverse entry, to push onto the other stack.
 * A `patch` marks only the cells that it changed as dirty.
 * So undo and redo get the same cheap incremental re-evaluation as a normal edit.
 * A `full` snapshot cannot know what changed without a full board diff.
 * So it invalidates everything.
 */
function applyEntry(session: SessionState, entry: HistoryEntry): HistoryEntry {
    if (entry.kind === "pen") {
        const inverse: HistoryEntry = { kind: "pen", pen: session.pen };
        session.pen = entry.pen;
        return inverse;
    }
    if (entry.kind === "full") {
        const inverse: HistoryEntry = { kind: "full", snapshot: serializeBoard(session) };
        restoreBoard(session, entry.snapshot);
        invalidateEvaluation(session);
        return inverse;
    }

    const inverse = new Map<CellId, CellState | undefined>();
    for (const [cell, state] of entry.patch) {
        inverse.set(cell, session.board.get(cell));
        if (state === undefined) session.board.delete(cell);
        else session.board.set(cell, state);
    }
    markDirty(session, entry.patch.keys());
    return { kind: "patch", patch: inverse };
}

function serializeBoard(session: SessionState): string {
    return JSON.stringify({ board: [...session.board.entries()], pen: session.pen });
}

function restoreBoard(session: SessionState, serialized: string): void {
    const { board, pen } = JSON.parse(serialized) as { board: [CellId, CellState][]; pen: PenState };
    session.board = new Map(board);
    session.pen = pen;
}
