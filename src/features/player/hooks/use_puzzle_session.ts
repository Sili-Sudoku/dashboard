/**
 * Connects the framework-agnostic `PuzzleSession` to React.
 * It adds two interaction pieces that belong to the app, not to the runtime:
 * keyboard input and progress persistence.
 */

import type { RefObject } from "react";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { getSettings } from "@/hooks/use_settings.ts";
import { dismissToastByKey, toast } from "@/components/ui/toast/toast.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import { PuzzleSession } from "@/engine/runtime/session.ts";

import { useKeyboardInput } from "./use_keyboard_input.ts";
import { useSolveTimer } from "./use_solve_timer.ts";
import { readPen, readProgress, writePen, writeProgress } from "./session_storage.ts";

const CHECK_TOAST_KEY = "cpr-w2dh-check";

/** A second history that Undo/Redo of the board uses when its own history (entered digits and notes) is empty.
 *  It holds the edits of the Author page to the puzzle definition.
 *  So one Undo/Redo control covers both. */
export interface ExternalHistory {
    canUndo: boolean;
    canRedo: boolean;
    undo: () => void;
    redo: () => void;
}

/**
 * `scope` is the root element of the player.
 * Keyboard shortcuts fire only for key events that start inside it (focused board, number pad, controls).
 * So typing elsewhere on the page (a dialog, the site header) cannot edit a cell.
 */
export const usePuzzleSession = (
    puzzle: CompiledPuzzle,
    scope: RefObject<HTMLElement | null>,
    externalHistory?: ExternalHistory,
    timerPaused = false,
) => {
    const session = useMemo(
        () =>
            new PuzzleSession(puzzle, {
                initialProgress: readProgress(puzzle.metadata.id),
                initialPen: readPen(puzzle.metadata.id),
                checkNotesOnLeave: getSettings().checkNotesOnLeave,
            }),
        [puzzle],
    );

    useSyncExternalStore(
        useCallback((cb) => session.subscribe(cb), [session]),
        () => session.revision,
    );

    // The check result is a transient toast, not board state.
    // A *revealed* mistake stays red and flagged until it is fixed.
    // A plain confirmation has nothing to keep showing.
    // The result is here, not in the component, so the Check button and the 'V' hotkey below
    // give the same feedback. The keyboard is a shortcut for the same action.
    const check = useCallback(() => {
        const outcome = session.checkAgainstSolution();
        if (outcome === "revealed") {
            // No toast. The highlighted cells are the feedback.
            dismissToastByKey(CHECK_TOAST_KEY);
            return;
        }
        if (outcome === "clean")
            toast("Everything is correct", { kind: "success", key: CHECK_TOAST_KEY, duration: 2500 });
        else if (outcome === "mistake-value")
            toast("At least 1 digit entered is wrong", { kind: "error", key: CHECK_TOAST_KEY, duration: 2500 });
        else
            toast("At least 1 note removes the correct digit", {
                kind: "error",
                key: CHECK_TOAST_KEY,
                duration: 2500,
            });
    }, [session]);

    // Undo/redo: the history of the board first, then the external history (if given).
    // Use a ref. Then the keyboard handler below always sees the latest callbacks,
    // and it does not register again on each render.
    const externalRef = useRef(externalHistory);
    useEffect(() => {
        externalRef.current = externalHistory;
    });
    const undo = useCallback(() => {
        if (session.canUndo) session.undo();
        else if (externalRef.current?.canUndo) externalRef.current.undo();
    }, [session]);
    const redo = useCallback(() => {
        if (session.canRedo) session.redo();
        else if (externalRef.current?.canRedo) externalRef.current.redo();
    }, [session]);

    // Persist progress after each change.
    const saveTimer = useRef<number | undefined>(undefined);
    useEffect(() => {
        return session.subscribe(() => {
            window.clearTimeout(saveTimer.current);
            saveTimer.current = window.setTimeout(() => {
                writeProgress(puzzle.metadata.id, session.toProgress());
                writePen(puzzle.metadata.id, session.toPen());
            }, 150);
        });
    }, [session, puzzle.metadata.id]);

    const { elapsedMs, bestElapsedMs, resetTimer } = useSolveTimer(session, puzzle.metadata.id, timerPaused);
    useKeyboardInput(session, scope, puzzle, { check, undo, redo });

    return {
        session,
        check,
        undo,
        redo,
        canUndo: session.canUndo || !!externalHistory?.canUndo,
        canRedo: session.canRedo || !!externalHistory?.canRedo,
        elapsedMs,
        bestElapsedMs,
        resetTimer,
    };
};
