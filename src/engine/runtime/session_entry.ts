/** Entry of values, notes and colours. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { MARK_COLOR_COUNT, markIndexForDigit } from "@/engine/runtime/mark_colors.ts";
import { EMPTY_CELL, toggleSet } from "@/engine/runtime/cell_state.ts";
import type { CellState } from "@/engine/runtime/session_types.ts";
import type { SessionState } from "@/engine/runtime/session_state.ts";
import { emit, markDirty } from "@/engine/runtime/session_state.ts";
import { pushPatch } from "@/engine/runtime/session_history.ts";
import { targets } from "@/engine/runtime/session_pen.ts";

/** Applies a plain digit press as the active `inputMode` requires. */
export function input(session: SessionState, digit: number): void {
    if (session.inputMode === "pen") return; // the pen draws on the board. Digits do nothing.
    if (session.inputMode === "corner") return toggleCornerNote(session, digit);
    if (session.inputMode === "center") return toggleCenterNote(session, digit);
    if (session.inputMode === "color") {
        // Colour k is the k-th key of the pad. A puzzle with fewer digits has fewer colours (see the number pad).
        const colorCount = session.puzzle.domain.filter((v) => v !== 0).length;
        const index = digit > colorCount ? undefined : markIndexForDigit(digit);
        if (index !== undefined) toggleColor(session, index);
        return;
    }

    const cells = targets(session);
    if (cells.length === 0) return;
    if (!session.puzzle.domain.includes(digit)) return;

    pushPatch(session, cells);
    session.checkArmed = false;
    for (const cell of cells) {
        session.board.set(cell, {
            ...(session.board.get(cell) ?? EMPTY_CELL),
            value: digit,
            notes: [],
            centerNotes: [],
        });
        session.incorrectCells.delete(cell);
    }
    markDirty(session, cells);
    emit(session);
}

/**
 * Corrects a value that the player is still typing. It does not push a new undo step.
 * It is for multi-digit domains (#large-domain follow-up).
 * There, `input()` enters the first keystroke of a number at once, so the player gets instant feedback.
 * The player does not wait for the whole number.
 * A second keystroke then changes it to the full value.
 * One logical "type a value" action must be one undo step, not one for each keystroke.
 */
export function replaceValue(session: SessionState, digit: number): void {
    if (session.inputMode !== "digit") return;
    const cells = targets(session);
    if (cells.length === 0) return;
    if (!session.puzzle.domain.includes(digit)) return;

    session.checkArmed = false;
    for (const cell of cells) {
        session.board.set(cell, {
            ...(session.board.get(cell) ?? EMPTY_CELL),
            value: digit,
            notes: [],
            centerNotes: [],
        });
        session.incorrectCells.delete(cell);
    }
    markDirty(session, cells);
    emit(session);
}

/** Toggles a corner note directly. `inputMode` has no effect. */
export function toggleCornerNote(session: SessionState, digit: number): void {
    toggleNote(session, digit, "notes");
}

/** Toggles a centre (candidate) note directly. `inputMode` has no effect. */
export function toggleCenterNote(session: SessionState, digit: number): void {
    toggleNote(session, digit, "centerNotes");
}

/**
 * Toggles palette colour `index` on the selection.
 * Unlike digits and notes, it applies to givens too. To mark a clue is a main use of colours.
 * It does not change the value and notes of the cell.
 * If all targets have the colour, it removes the colour from all of them.
 * Otherwise, it adds the colour to the other targets.
 * Thus one press on a mixed selection paints the whole selection.
 */
export function toggleColor(session: SessionState, index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= MARK_COLOR_COUNT) return;
    const cells = session.selection.size > 0 ? [...session.selection] : session.cursor ? [session.cursor] : [];
    if (cells.length === 0) return;

    const has = (c: CellId) => (session.board.get(c)?.colors ?? []).includes(index);
    const remove = cells.every(has);

    pushPatch(session, cells);
    for (const cell of cells) {
        const current = session.board.get(cell) ?? EMPTY_CELL;
        const colors = remove
            ? current.colors.filter((c) => c !== index)
            : [...new Set([...current.colors, index])].sort((a, b) => a - b);
        setOrDrop(session, cell, { ...current, colors });
    }
    emit(session);
}

/** Stores `state`. If the cell has nothing left, it deletes the entry of the cell. */
export function setOrDrop(session: SessionState, cell: CellId, state: CellState): void {
    if (
        state.value === null &&
        state.notes.length === 0 &&
        state.centerNotes.length === 0 &&
        state.colors.length === 0
    ) {
        session.board.delete(cell);
    } else {
        session.board.set(cell, state);
    }
}

/**
 * One digit, many cells. If every selected cell without a value has the note, it comes off all of them.
 * Otherwise it goes on all of them. Cells that differ never swap: a note must not flip in each cell by itself.
 */
function toggleNote(session: SessionState, digit: number, field: "notes" | "centerNotes"): void {
    if (!session.puzzle.domain.includes(digit)) return;
    const cells = targets(session).filter((cell) => (session.board.get(cell) ?? EMPTY_CELL).value === null);
    if (cells.length === 0) return;

    const remove = cells.every((cell) => (session.board.get(cell) ?? EMPTY_CELL)[field].includes(digit));
    pushPatch(session, cells);
    session.checkArmed = false;
    for (const cell of cells) {
        const current = session.board.get(cell) ?? EMPTY_CELL;
        // toggleSet flips the note, so a cell that already has it (when the others get it) stays as it is.
        const has = current[field].includes(digit);
        const notes = has === remove ? toggleSet(current[field], digit) : current[field];
        setOrDrop(session, cell, { ...current, [field]: notes });
    }
    emit(session);
}
