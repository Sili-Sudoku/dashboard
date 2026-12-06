/**
 * PuzzleSession: interactive state on top of a compiled puzzle.
 *
 * This class is generic on purpose. It uses cell ids and a value domain.
 * It never uses "9x9" or "digits 1-9".
 * It is a plain class that owns mutable state and tells subscribers about changes.
 * Thus a React hook can connect to it with `useSyncExternalStore`.
 *
 * Responsibilities: selection and keyboard cursor, value and pencil-mark entry,
 * undo and redo, memoised constraint evaluation, and progress snapshots for storage.
 *
 * The class owns one `SessionState` and calls plain functions, one file for each concern.
 * Import order: session_state <- session_reads <- session_history <- session_pen <- session_entry <- session_erase.
 * session_selection uses only session_state and session_reads. There is no cycle.
 */

import type { CellId, Direction, Geometry } from "@/engine/runtime/geometry.ts";
import type { CompiledPuzzle, VisualObject } from "@/engine/runtime/puzzle.ts";
import { lookupFromRecord, type EvaluationResult } from "@/engine/runtime/evaluate.ts";
import { sanitizePen, type PenPoint, type PenState } from "@/engine/runtime/pen.ts";
import type {
    CellState,
    CheckOutcome,
    InputMode,
    ProgressSnapshot,
    SelectMode,
    SessionOptions,
} from "@/engine/runtime/session_types.ts";
import { createSessionState, type SessionState } from "@/engine/runtime/session_state.ts";
import * as reads from "@/engine/runtime/session_reads.ts";
import * as history from "@/engine/runtime/session_history.ts";
import * as selection from "@/engine/runtime/session_selection.ts";
import * as pen from "@/engine/runtime/session_pen.ts";
import * as entry from "@/engine/runtime/session_entry.ts";
import * as erase from "@/engine/runtime/session_erase.ts";

export type * from "@/engine/runtime/session_types.ts";
export { penStorageKey, progressStorageKey, statsStorageKey } from "@/engine/runtime/session_types.ts";

export class PuzzleSession {
    private readonly state: SessionState;

    constructor(puzzle: CompiledPuzzle, options: SessionOptions = {}) {
        const state = createSessionState(puzzle);
        this.state = state;
        if (options.onChange) state.listeners.add(options.onChange);
        if (options.initialProgress) history.applyProgress(state, options.initialProgress);
        if (options.initialPen) state.pen = sanitizePen(options.initialPen);
        if (options.checkNotesOnLeave !== undefined) state.checkNotesOnLeave = options.checkNotesOnLeave;
        this.valueOf = state.valueOf;
    }

    get puzzle(): CompiledPuzzle {
        return this.state.puzzle;
    }
    get geometry(): Geometry {
        return this.state.geometry;
    }
    get inputMode(): InputMode {
        return this.state.inputMode;
    }
    set inputMode(mode: InputMode) {
        this.state.inputMode = mode;
    }
    /** Opt-in: when the cursor leaves a cell, flag the cell if its centre notes do not include the solution digit. */
    get checkNotesOnLeave(): boolean {
        return this.state.checkNotesOnLeave;
    }
    set checkNotesOnLeave(on: boolean) {
        this.state.checkNotesOnLeave = on;
    }

    readonly valueOf: (cell: CellId) => number | null;

    subscribe = (listener: () => void): (() => void) => {
        this.state.listeners.add(listener);
        return () => this.state.listeners.delete(listener);
    };

    /** Change counter that only increases. It gives a stable snapshot for `useSyncExternalStore`. */
    get revision(): number {
        return this.state.revisionCount;
    }

    // --- reads ------------------------------------------------------------

    isGiven(cell: CellId): boolean {
        return reads.isGiven(this.state, cell);
    }
    cellState(cell: CellId): CellState {
        return reads.cellState(this.state, cell);
    }
    /** What to show the player for `cell`. A given that fog hides shows the guess of the player. */
    displayState(cell: CellId): CellState {
        return reads.displayState(this.state, cell);
    }
    getSelection(): ReadonlySet<CellId> {
        return reads.getSelection(this.state);
    }
    getCursor(): CellId | null {
        return reads.getCursor(this.state);
    }
    /** Whether the player asked to highlight every cell that has the cursor cell's digit. */
    isMatchHighlighted(): boolean {
        return reads.isMatchHighlighted(this.state);
    }
    getRuledOutNotes(): ReadonlyMap<CellId, ReadonlySet<number>> {
        return reads.getRuledOutNotes(this.state);
    }
    /** Cells whose centre notes exclude the solution digit. `checkNotesOnLeave` or `checkAgainstSolution` sets them. */
    getFlaggedCells(): ReadonlySet<CellId> {
        return this.state.flaggedCells;
    }
    /** Cells flagged by `checkAgainstSolution` as holding a value that does not match the solution. */
    getIncorrectCells(): ReadonlySet<CellId> {
        return this.state.incorrectCells;
    }
    /** Cells that fog still hides (see `runtime/fog.ts`). Empty for puzzles without `fog`. */
    getHiddenCells(): ReadonlySet<CellId> {
        return reads.getHiddenCells(this.state);
    }
    /** Cells that no dynamic rule has made `appear` yet. They are not drawn and not selectable. */
    getAbsentCells(): ReadonlySet<CellId> {
        return reads.getAbsentCells(this.state);
    }
    /** The visual objects to draw now. Dynamic rules can show or hide some of them. */
    getVisibleObjects(): readonly VisualObject[] {
        return reads.getVisibleObjects(this.state);
    }
    get evaluation(): EvaluationResult {
        return reads.getEvaluation(this.state);
    }
    get canUndo(): boolean {
        return this.state.history.canUndo;
    }
    get canRedo(): boolean {
        return this.state.history.canRedo;
    }

    // --- selection -------------------------------------------------------

    select(cell: CellId, mode: SelectMode = "replace"): void {
        selection.select(this.state, cell, mode);
    }
    /** Clears the selection *and* the cursor ring. Nothing stays highlighted. */
    selectNone(): void {
        selection.selectNone(this.state);
    }
    moveCursor(dir: Direction, extend = false): void {
        selection.moveCursor(this.state, dir, extend);
    }
    /** Selects every cell that matches the cursor cell. It returns whether it selected. */
    selectSameValue(): boolean {
        return selection.selectSameValue(this.state);
    }
    /** Double-click on the cursor cell: select every match, and highlight its digit until the cursor moves. */
    highlightMatches(): void {
        selection.highlightMatches(this.state);
    }
    /** Moves the cursor to the next empty cell (`direction` -1: the previous one). Returns whether it moved. */
    jumpToEmptyCell(direction: 1 | -1, wrap = true): boolean {
        return selection.jumpToEmptyCell(this.state, direction, wrap);
    }
    /** Manual "check" of the whole board against the known solution (see `session_selection.ts`). */
    checkAgainstSolution(): CheckOutcome {
        return selection.checkAgainstSolution(this.state);
    }

    // --- mutation -------------------------------------------------------

    setInputMode(mode: InputMode): void {
        pen.setInputMode(this.state, mode);
    }
    getPen(): PenState {
        return this.state.pen;
    }
    /** Draws one pen stroke along the given lattice points. It is one undo step. */
    penStroke(points: readonly PenPoint[]): void {
        pen.penStroke(this.state, points);
    }
    /** A click at a lattice point. The mark there cycles nothing -> X -> O -> nothing. It is one undo step. */
    penMark(point: PenPoint): void {
        pen.penMark(this.state, point);
    }
    clearPen(): void {
        pen.clearPen(this.state);
    }
    /** The pen layer as plain data for storage. */
    toPen(): PenState {
        return this.state.pen;
    }
    setCheckNotesOnLeave(on: boolean): void {
        pen.setCheckNotesOnLeave(this.state, on);
    }
    /** Applies a plain digit press as the active `inputMode` requires. */
    input(digit: number): void {
        entry.input(this.state, digit);
    }
    /** Corrects a value that the player is still typing. It does not push a new undo step. */
    replaceValue(digit: number): void {
        entry.replaceValue(this.state, digit);
    }
    /** Toggles a corner note directly. `inputMode` has no effect. */
    toggleCornerNote(digit: number): void {
        entry.toggleCornerNote(this.state, digit);
    }
    /** Toggles a centre (candidate) note directly. `inputMode` has no effect. */
    toggleCenterNote(digit: number): void {
        entry.toggleCenterNote(this.state, digit);
    }
    /** Toggles palette colour `index` on the selection. It applies to givens too. */
    toggleColor(index: number): void {
        entry.toggleColor(this.state, index);
    }
    /** Peels one layer off the selected cells (see `session_erase.ts`). */
    erase(): void {
        erase.erase(this.state);
    }
    undo(): void {
        history.undo(this.state);
    }
    redo(): void {
        history.redo(this.state);
    }
    reset(): void {
        history.reset(this.state);
    }

    // --- persistence ---------------------------------------------------

    toProgress(): ProgressSnapshot {
        return history.toProgress(this.state);
    }
    loadProgress(snapshot: ProgressSnapshot): void {
        history.loadProgress(this.state, snapshot);
    }
}

export { lookupFromRecord };
