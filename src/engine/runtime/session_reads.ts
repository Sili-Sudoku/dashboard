/** Reads of a session: cells, selection, hidden and absent cells, evaluation. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { VisualObject } from "@/engine/runtime/puzzle.ts";
import { evaluate, evaluateIncremental, ruledOutNotes, type EvaluationResult } from "@/engine/runtime/evaluate.ts";
import { hiddenCells } from "@/engine/runtime/fog.ts";
import { ruleAbsentCells, visibleObjects } from "@/engine/runtime/rules.ts";
import { EMPTY_CELL } from "@/engine/runtime/cell_state.ts";
import type { CellState } from "@/engine/runtime/session_types.ts";
import type { SessionState } from "@/engine/runtime/session_state.ts";

export function isGiven(session: SessionState, cell: CellId): boolean {
    return cell in session.puzzle.givens;
}

export function cellState(session: SessionState, cell: CellId): CellState {
    const given = session.puzzle.givens[cell];
    if (given !== undefined) {
        return { value: given, notes: [], centerNotes: [], colors: session.board.get(cell)?.colors ?? [] };
    }
    return session.board.get(cell) ?? EMPTY_CELL;
}

/**
 * What to show the player for `cell`.
 * `cellState` and `valueOf` are different: they always give priority to a given,
 * because that is what a given *is* for evaluation and fog reveal.
 * While fog hides a given, the player cannot tell it from a hidden empty cell.
 * So it must behave like an empty cell on screen.
 * Show (and accept) the guess of the player.
 * Use the real given only after it is revealed.
 */
export function displayState(session: SessionState, cell: CellId): CellState {
    if (isGiven(session, cell) && getHiddenCells(session).has(cell)) {
        return session.board.get(cell) ?? EMPTY_CELL;
    }
    return cellState(session, cell);
}

export function getSelection(session: SessionState): ReadonlySet<CellId> {
    // Return a copy, not the live Set. `select(cell, "add")` changes `session.selection` in place.
    // If every call returned the same reference, the React state setter of a consumer
    // would see an Object.is-equal value. It would skip the render during a drag,
    // although the members changed.
    return new Set(session.selection);
}

export function getCursor(session: SessionState): CellId | null {
    return session.cursor;
}

/** Whether the player asked to highlight every cell that has the cursor cell's digit. */
export function isMatchHighlighted(session: SessionState): boolean {
    return session.matchCell !== null && session.matchCell === session.cursor;
}
/**
 * The note digits (corner and centre) that a placed digit already rules out, for each cell.
 * It uses the constraints of the puzzle, not only the rows, columns and boxes.
 */
export function getRuledOutNotes(session: SessionState): ReadonlyMap<CellId, ReadonlySet<number>> {
    const hidden = getHiddenCells(session);
    const noted = new Map<CellId, number[]>();
    for (const [cell, state] of session.board) {
        if (state.value !== null || hidden.has(cell)) continue;
        const digits = [...new Set([...state.notes, ...state.centerNotes])];
        if (digits.length > 0) noted.set(cell, digits);
    }
    return ruledOutNotes(session.puzzle, session.valueOf, noted);
}
/** Cells that fog still hides (see `runtime/fog.ts`). Empty for puzzles without `fog`. */
export function getHiddenCells(session: SessionState): ReadonlySet<CellId> {
    return hiddenCells(session.puzzle, session.valueOf);
}

/** Cells that no dynamic rule has made `appear` yet. They are not drawn and not selectable. */
export function getAbsentCells(session: SessionState): ReadonlySet<CellId> {
    return ruleAbsentCells(session.puzzle, session.valueOf);
}

/** The visual objects to draw now. Dynamic rules can show or hide some of them. */
export function getVisibleObjects(session: SessionState): readonly VisualObject[] {
    return visibleObjects(session.puzzle, session.valueOf);
}

export function getEvaluation(session: SessionState): EvaluationResult {
    if (!session.cachedEvaluation) {
        session.cachedEvaluation = evaluate(session.puzzle, session.valueOf);
    } else if (session.dirtyCells.size > 0) {
        session.cachedEvaluation = evaluateIncremental(
            session.puzzle,
            session.valueOf,
            session.cachedEvaluation,
            session.dirtyCells,
        );
    }
    session.dirtyCells.clear();
    return session.cachedEvaluation;
}
