import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Timer } from "lucide-react";

import type { CompiledPuzzle, VisualObject } from "@/engine/runtime/puzzle.ts";
import { useSettings } from "@/hooks/use_settings.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import Board, { type ZoomControls } from "@/components/board/index.tsx";
import { useMediaQuery } from "@/hooks/use_media_query.ts";
import { usePageActionsSlot } from "@/hooks/page_header.ts";

import { describeCell } from "@/features/player/describe_cell.ts";
import { formatElapsed } from "@/features/player/format_elapsed.ts";
import { usePuzzleSession, type ExternalHistory } from "@/features/player/hooks/use_puzzle_session.ts";
import { usePaintHandlers } from "@/features/player/hooks/use_paint_handlers.ts";
import { usePlayerScene } from "@/features/player/hooks/use_player_scene.ts";
import { useRegionReadout } from "@/features/player/hooks/use_region_readout.ts";
import { useSidePin } from "@/features/player/hooks/use_side_pin.ts";
import { useStackedMenuItems } from "@/features/player/hooks/use_stacked_menu_items.tsx";
import SidePanel from "@/features/player/components/side-panel";
import SolvedCelebration from "@/features/player/components/solved-celebration";
import type { IntroProps } from "@/features/player/components/puzzle-intro";

export type { IntroProps };

import "./style.css";

/** At or below this width, the sidebar stacks under the board (player.css).
 *  The timer and the zoom controls then move into the menu of the pad. */
const STACKED_QUERY = "(max-width: 820px)";

interface Props {
    puzzle: CompiledPuzzle;
    /** Reports the selection of the board on each change.
     *  It is the same Set that the click, drag and shift-click digit-entry flow maintains.
     *  A caller, such as the visual builder of the Author page, can read the selected cells
     *  without a second board only to pick cells.
     *  Selection and typing behavior are not affected. This is a read-only mirror. */
    onSelectionChange?: (selection: ReadonlySet<CellId>) => void;
    /** Fires when a click or drag gesture on the board ends (pointer up or leave).
     *  The visual builder uses it to commit a constraint when a drag places it, with no separate "Add" click. */
    onSelectionEnd?: () => void;
    /** Extra visual objects that the board draws as part of the puzzle, without a change to the puzzle or session.
     *  The visual builder uses them to show the graphics of a constraint that is in progress
     *  (for example the line of a thermometer) while cells are dragged, before the constraint is committed. */
    previewObjects?: readonly VisualObject[];
    /** Compiled constraint ids to draw in red, instead of a hidden preview.
     *  Example: the visual builder of the Author page, when a placed constraint conflicts with
     *  the declared solution of the puzzle (see `solutionViolations` in `compile.ts`). Visual only. */
    invalidConstraintIds?: ReadonlySet<string>;
    /** Shows the declared solution of the puzzle, filled in, instead of the board state of the player or session.
     *  It is a display override only. It does not change the session, so when it is off again,
     *  the cells show what was really entered. It does nothing for a puzzle with no solution. */
    showSolution?: boolean;
    /** Keep the footer of the board (timer and zoom button) in the stacked or phone layout.
     *  Normally the controls menu holds them there. Use it for a caller that hides the sidebar with that menu. */
    keepFooter?: boolean;
    /** A row above the grid, with the same left edge (for example the Edit / Test bar of the Author page). */
    header?: ReactNode;
    /** Undo and redo that go past the history of the board (see ExternalHistory). */
    externalHistory?: ExternalHistory;
    /** The introduction popup of Play. The timer waits while it is open. Not for the Author page. */
    intro?: IntroProps;
}

export default function PuzzlePlayer({
    puzzle,
    onSelectionChange,
    onSelectionEnd,
    previewObjects,
    invalidConstraintIds,
    showSolution,
    keepFooter,
    header,
    externalHistory,
    intro,
}: Props) {
    const rootRef = useRef<HTMLDivElement>(null);
    const boardColRef = useRef<HTMLDivElement>(null);
    const { session, check, undo, redo, canUndo, canRedo, elapsedMs, bestElapsedMs, resetTimer } = usePuzzleSession(
        puzzle,
        rootRef,
        externalHistory,
        intro?.open,
    );

    // The celebration opens when the puzzle *becomes* solved during this visit. A puzzle that was already solved
    // when the page loaded gets the quiet "Solved!" strip only.
    const [wasComplete, setWasComplete] = useState(session.evaluation.complete);
    const [celebrating, setCelebrating] = useState(false);
    if (session.evaluation.complete !== wasComplete) {
        setWasComplete(session.evaluation.complete);
        setCelebrating(session.evaluation.complete);
    }

    useEffect(() => {
        onSelectionChange?.(session.getSelection());
        // session.revision (not session itself) is the real change signal.
        // The scene recompute uses the same dependency.
    }, [session, session.revision, onSelectionChange]);
    useSidePin(rootRef, boardColRef);

    const [settings] = useSettings();
    const stacked = useMediaQuery(STACKED_QUERY);
    // On a wide window the timer and the zoom button sit in the navbar. Stacked layouts: see useStackedMenuItems.
    const actionsSlot = usePageActionsSlot();
    const [zoom, setZoom] = useState<ZoomControls | null>(null);
    const scene = usePlayerScene(puzzle, session, { previewObjects, invalidConstraintIds, showSolution });

    const { onPaintStart, onPaintMove, onPaintEnd, onCellDoubleClick } = usePaintHandlers(session, onSelectionEnd);

    const hintId = useId();
    const cursorCell = scene.cells.find((c) => c.ring === "cursor");
    const selectedCount = scene.cells.filter((c) => c.ring !== null).length;
    const cursorAnnouncement = cursorCell
        ? describeCell(cursorCell) + (selectedCount > 1 ? `. ${selectedCount} cells selected` : "")
        : "";
    const readout = useRegionReadout(rootRef, puzzle, scene);
    const stackedMenuItems = useStackedMenuItems(stacked, elapsedMs, zoom);
    return (
        <div className="puzzle-player" ref={rootRef} data-dock={settings.dockControlsBottom ? "bottom" : "top"}>
            <div className="pp-board-col" ref={boardColRef}>
                <Board
                    label={`${puzzle.metadata.title}, puzzle board`}
                    describedBy={hintId}
                    scene={scene}
                    pen={
                        session.inputMode === "pen"
                            ? {
                                  segments: session.getPen().segments,
                                  onStroke: (points) => session.penStroke(points),
                                  onMark: (point) => session.penMark(point),
                              }
                            : undefined
                    }
                    onPaintStart={onPaintStart}
                    onPaintMove={onPaintMove}
                    onPaintEnd={onPaintEnd}
                    onCellDoubleClick={onCellDoubleClick}
                    onClearSelection={() => session.selectNone()}
                    hideFooter={stacked && !keepFooter}
                    footerSlot={keepFooter ? undefined : actionsSlot}
                    header={header}
                    onZoomControls={setZoom}
                    footer={
                        <>
                            <div className="pp-timer">
                                <Timer size={15} />
                                {formatElapsed(elapsedMs)}
                            </div>
                            <p className="sr-only" id={hintId}>
                                Click or drag to select. Press digits to enter. See the keyboard shortcuts below.
                            </p>
                        </>
                    }
                />
                {celebrating && (
                    <SolvedCelebration
                        time={formatElapsed(elapsedMs)}
                        best={bestElapsedMs !== undefined ? formatElapsed(bestElapsedMs) : undefined}
                        newBest={bestElapsedMs !== undefined && bestElapsedMs >= elapsedMs}
                        onClose={() => setCelebrating(false)}
                    />
                )}
            </div>

            <SidePanel
                puzzle={puzzle}
                session={session}
                announcement={cursorAnnouncement}
                readout={readout}
                palette={settings.markColors}
                canUndo={canUndo}
                canRedo={canRedo}
                onUndo={undo}
                onRedo={redo}
                onReset={() => {
                    session.reset();
                    resetTimer();
                }}
                onCheck={puzzle.solution ? check : undefined}
                extraItems={stackedMenuItems}
                intro={intro}
            />
        </div>
    );
}
