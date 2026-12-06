import type { ReactNode } from "react";

import PuzzlePlayer from "@/features/player/index.tsx";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

import type { useVisualBuilder } from "../../hooks/use_visual_builder.ts";

/** The preview of the puzzle: a plain player to test as a solver, or the player with the author extras.
 *  The extras are builder hooks, red conflict marking, solution overlay, and puzzle-edit undo history. */
export default function Preview({
    compiled,
    submittedLength,
    testing,
    bar,
    onSelectionChange,
    history,
    visualState,
    invalidConstraintIds,
    showSolution,
}: {
    compiled: CompiledPuzzle | undefined;
    submittedLength: number;
    testing: boolean;
    bar: ReactNode;
    onSelectionChange: (selection: ReadonlySet<CellId>) => void;
    history: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };
    visualState: ReturnType<typeof useVisualBuilder>;
    invalidConstraintIds: ReadonlySet<string>;
    showSolution: boolean;
}) {
    return (
        <div className={`author-preview${testing ? "" : " author-preview--editing"}`}>
            {compiled ? (
                testing ? (
                    <PuzzlePlayer
                        key={`${compiled.metadata.id}${submittedLength}-test`}
                        puzzle={compiled}
                        header={bar}
                    />
                ) : (
                    <PuzzlePlayer
                        key={compiled.metadata.id + submittedLength}
                        puzzle={compiled}
                        header={bar}
                        onSelectionChange={onSelectionChange}
                        externalHistory={history}
                        onSelectionEnd={visualState.onBoardSelectionEnd}
                        previewObjects={visualState.previewObjects}
                        invalidConstraintIds={invalidConstraintIds}
                        showSolution={showSolution}
                        keepFooter
                    />
                )
            ) : (
                <p className="author-hint">Fix the errors on the left to see a preview.</p>
            )}
        </div>
    );
}
