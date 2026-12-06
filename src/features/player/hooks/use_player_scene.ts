import { useMemo } from "react";

import { buildScene } from "@/components/board/scene.ts";
import type { CompiledPuzzle, VisualObject } from "@/engine/runtime/puzzle.ts";
import { useSettings } from "@/hooks/use_settings.ts";

import type { PuzzleSession } from "@/engine/runtime/session.ts";

/** The scene that the board draws: the puzzle, the state of the session, and the extras of the caller. */
export const usePlayerScene = (
    puzzle: CompiledPuzzle,
    session: PuzzleSession,
    extras: {
        previewObjects?: readonly VisualObject[];
        invalidConstraintIds?: ReadonlySet<string>;
        showSolution?: boolean;
    },
) => {
    const { previewObjects, invalidConstraintIds, showSolution } = extras;
    const [settings] = useSettings();
    return useMemo(
        () =>
            buildScene({
                puzzle: (() => {
                    // Dynamic rules can show or hide objects when the board changes.
                    const objects = session.getVisibleObjects();
                    return previewObjects?.length
                        ? { ...puzzle, objects: [...objects, ...previewObjects] }
                        : objects === puzzle.objects
                          ? puzzle
                          : { ...puzzle, objects };
                })(),
                valueOf: (c) =>
                    showSolution && puzzle.solution?.[c] !== undefined
                        ? puzzle.solution[c]
                        : session.displayState(c).value,
                notesOf: (c) => session.displayState(c).notes,
                centerNotesOf: (c) => session.displayState(c).centerNotes,
                flaggedCells: session.getFlaggedCells(),
                ruledOutNotes: session.getRuledOutNotes(),
                incorrectCells: session.getIncorrectCells(),
                isGiven: (c) => session.isGiven(c),
                selection: session.getSelection(),
                cursor: session.getCursor(),
                evaluation: session.evaluation,
                hiddenCells: session.getHiddenCells(),
                absentCells: session.getAbsentCells(),
                invalidConstraintIds,
                highlightSameValue: settings.highlightSameValue && session.isMatchHighlighted(),
                colorsOf: (c) => session.displayState(c).colors,
                markPalette: settings.markColors,
                pen: session.getPen(),
            }),
        // session.revision drives re-renders through useSyncExternalStore in the hook
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [
            puzzle,
            session,
            session.revision,
            previewObjects,
            invalidConstraintIds,
            showSolution,
            settings.highlightSameValue,
            settings.markColors,
        ],
    );
};
