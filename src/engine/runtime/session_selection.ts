/** Selection, cursor movement and the check against the solution. */

import type { CellId, Direction } from "@/engine/runtime/geometry.ts";
import type { CellState, CheckOutcome, SelectMode } from "@/engine/runtime/session_types.ts";
import type { SessionState } from "@/engine/runtime/session_state.ts";
import { emit } from "@/engine/runtime/session_state.ts";
import { getAbsentCells, getHiddenCells, isGiven } from "@/engine/runtime/session_reads.ts";

/**
 * Double-click on the cursor cell. It selects every cell that matches it, so the player can edit them together.
 * A cell with a digit also asks for the highlight of that digit, until the cursor moves.
 */
export function highlightMatches(session: SessionState): void {
    if (!selectSameValue(session)) return;
    if (session.valueOf(session.cursor!) !== null) session.matchCell = session.cursor;
    emit(session);
}
export function select(session: SessionState, cell: CellId, mode: SelectMode = "replace"): void {
    if (!session.geometry.has(cell) || getAbsentCells(session).has(cell)) return;
    leaveCursorCell(session, cell);
    if (mode === "replace") {
        session.selection = new Set([cell]);
    } else if (mode === "add") {
        session.selection.add(cell);
    } else {
        if (session.selection.has(cell)) session.selection.delete(cell);
        else session.selection.add(cell);
    }
    session.cursor = cell;
    emit(session);
}

/** Clears the selection *and* the cursor ring. Nothing stays highlighted. */
export function selectNone(session: SessionState): void {
    leaveCursorCell(session, null);
    session.selection.clear();
    session.cursor = null;
    emit(session);
}

export function moveCursor(session: SessionState, dir: Direction, extend = false): void {
    if (!session.cursor) {
        // There is no cursor (for example, right after selectNone()).
        // An arrow key puts the cursor on the first cell. It does not step from nowhere.
        const first = session.geometry.cells[0];
        if (!first) return;
        session.cursor = first;
        session.selection = new Set([first]);
        emit(session);
        return;
    }
    // The cursor steps over cells that are not on the board yet, like a gap between grids.
    const absent = getAbsentCells(session);
    let next = session.geometry.step(session.cursor, dir);
    while (next && absent.has(next)) next = session.geometry.step(next, dir);
    if (!next) return;
    leaveCursorCell(session, next);
    session.cursor = next;
    if (extend) session.selection.add(next);
    else session.selection = new Set([next]);
    emit(session);
}

/**
 * Selects every cell that matches the cursor cell. A cell with a digit matches the cells with the same digit.
 * A cell without a digit but with colours matches the cells that have all of these colours.
 * Cells that fog hides or the board does not show yet never match.
 * It does nothing on any other cell. It returns whether it selected.
 */
export function selectSameValue(session: SessionState): boolean {
    const cursor = session.cursor;
    if (!cursor) return false;
    const value = session.valueOf(cursor);
    const colors = session.board.get(cursor)?.colors ?? [];
    if (value === null && colors.length === 0) return false;

    const hidden = getHiddenCells(session);
    const absent = getAbsentCells(session);
    const matches = (cell: CellId): boolean => {
        if (hidden.has(cell) || absent.has(cell)) return false;
        if (value !== null) return session.valueOf(cell) === value;
        const has = session.board.get(cell)?.colors ?? [];
        return colors.every((c) => has.includes(c));
    };
    session.selection = new Set([cursor, ...session.geometry.cells.filter(matches)]);
    emit(session);
    return true;
}

/**
 * Moves the cursor to the next empty cell (with `direction` -1, the previous empty cell).
 * It wraps around, unless `wrap` is false. Then it stops at the ends.
 * Returns whether it moved.
 */
export function jumpToEmptyCell(session: SessionState, direction: 1 | -1, wrap = true): boolean {
    const cells = session.geometry.cells;
    if (cells.length === 0) return false;
    const startIndex = session.cursor ? cells.indexOf(session.cursor) : -1;

    for (let step = 1; step <= cells.length; step++) {
        const raw = startIndex + direction * step;
        if (!wrap && (raw < 0 || raw >= cells.length)) return false;
        const index = ((raw % cells.length) + cells.length) % cells.length;
        const cell = cells[index];
        if (session.valueOf(cell) === null && !getAbsentCells(session).has(cell)) {
            leaveCursorCell(session, cell);
            session.cursor = cell;
            session.selection = new Set([cell]);
            emit(session);
            return true;
        }
    }
    return false;
}

/**
 * True if the centre notes of `state` do not include `answer` (a bad elimination).
 * Only centre notes count. By convention a centre note says that this cell *is* one of these digits,
 * so one that excludes the answer is a mistake. A corner note is scratch work across several cells
 * ("this digit goes here or here"), not a candidate list for one cell.
 */
function notesExcludeAnswer(state: CellState, answer: number): boolean {
    return state.centerNotes.length > 0 && !state.centerNotes.includes(answer);
}

/**
 * Checks `cell` again against `checkNotesOnLeave`. `cell` is the cell that the cursor is about to leave, if any.
 * It flags the cell if its notes do not include the declared solution digit.
 * This means that the player removed the right answer.
 * It does nothing if the cell is a given or has a value, has no solution on record,
 * or has no notes (nothing was removed).
 */
function leaveCursorCell(session: SessionState, nextCursor: CellId | null): void {
    if (session.cursor !== nextCursor) session.matchCell = null;
    if (!session.checkNotesOnLeave || !session.cursor || session.cursor === nextCursor) return;
    const cell = session.cursor;

    const answer = session.puzzle.solution?.[cell];
    const state = session.board.get(cell);
    if (answer === undefined || !state || state.value !== null) {
        session.flaggedCells.delete(cell);
        return;
    }

    if (notesExcludeAnswer(state, answer)) session.flaggedCells.add(cell);
    else session.flaggedCells.delete(cell);
}

/**
 * Manual "check" (the 'V' key of SudokuPad) of the whole board against the known solution, on request.
 * It is not live on purpose: a live check, or one that shows every mistake at once, turns the puzzle into
 * trial and error. So the first press only reports "mistake" and highlights nothing.
 * A second press in a row (no edit between) shows the cells: `incorrectCells` for a placed value that is legal
 * so far but wrong, `flaggedCells` for notes that removed the correct digit
 * (the check that `checkNotesOnLeave` does for one cell, run on all cells).
 * It does nothing if the puzzle has no declared solution.
 */
export function checkAgainstSolution(session: SessionState): CheckOutcome {
    const solution = session.puzzle.solution;
    if (!solution) return "clean";

    const incorrect = new Set<CellId>();
    const flagged = new Set<CellId>();
    for (const cell of session.geometry.cells) {
        if (isGiven(session, cell)) continue;
        const answer = solution[cell];
        if (answer === undefined) continue;
        const state = session.board.get(cell);
        if (!state) continue;

        if (state.value !== null) {
            if (state.value !== answer) incorrect.add(cell);
        } else if (notesExcludeAnswer(state, answer)) {
            flagged.add(cell);
        }
    }
    const clean = incorrect.size === 0 && flagged.size === 0;

    let outcome: CheckOutcome;
    if (clean) {
        outcome = "clean";
        session.checkArmed = false;
    } else if (session.checkArmed) {
        outcome = "revealed";
        session.checkArmed = false;
    } else {
        // A wrong placed value is the more useful problem to show.
        // It has priority over a note-elimination mistake when both are present.
        outcome = incorrect.size > 0 ? "mistake-value" : "mistake-notes";
        session.checkArmed = true;
    }

    if (outcome === "revealed" || outcome === "clean") {
        session.incorrectCells = incorrect;
        session.flaggedCells = flagged;
    } else {
        session.incorrectCells.clear();
        session.flaggedCells.clear();
    }
    emit(session);
    return outcome;
}
