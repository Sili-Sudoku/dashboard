/** The pen layer, the input mode and the target cells of an edit. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { InputMode } from "@/engine/runtime/session_types.ts";
import { EMPTY_PEN, cycleMark, applyStroke, type PenPoint, type PenState } from "@/engine/runtime/pen.ts";
import type { SessionState } from "@/engine/runtime/session_state.ts";
import { emit } from "@/engine/runtime/session_state.ts";
import { pushEntry } from "@/engine/runtime/session_history.ts";
import { getAbsentCells, getHiddenCells, isGiven } from "@/engine/runtime/session_reads.ts";

export function setInputMode(session: SessionState, mode: InputMode): void {
    session.inputMode = mode;
    emit(session);
}

/** Draws one pen stroke along the given lattice points. It is one undo step. */
export function penStroke(session: SessionState, points: readonly PenPoint[]): void {
    setPen(session, applyStroke(session.pen, points));
}

/** A click at a lattice point. The mark there cycles nothing -> X -> O -> nothing. It is one undo step. */
export function penMark(session: SessionState, point: PenPoint): void {
    setPen(session, cycleMark(session.pen, point));
}

export function clearPen(session: SessionState): void {
    setPen(session, EMPTY_PEN);
}

export function setPen(session: SessionState, next: PenState): void {
    if (next === session.pen) return;
    pushEntry(session, { kind: "pen", pen: session.pen });
    session.pen = next;
    emit(session);
}

export function setCheckNotesOnLeave(session: SessionState, on: boolean): void {
    session.checkNotesOnLeave = on;
    if (!on) session.flaggedCells.clear();
    emit(session);
}

export function targets(session: SessionState): CellId[] {
    const absent = getAbsentCells(session);
    const cells = (session.selection.size > 0 ? [...session.selection] : session.cursor ? [session.cursor] : []).filter(
        (c) => !absent.has(c),
    );
    // A given is normally immutable.
    // But while fog hides it, the player cannot tell it from a hidden empty cell.
    // So it stays editable, like an empty cell, until it is revealed.
    const hidden = getHiddenCells(session);
    return cells.filter((c) => !isGiven(session, c) || hidden.has(c));
}
