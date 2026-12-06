import { type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Scene } from "@/components/board/scene.ts";
import BoardSvg from "@/components/board/board-svg/index.tsx";
import ZoomFooter from "@/components/board/zoom-footer/index.tsx";
import { useBoardView, type ZoomControls } from "@/components/board/use_board_view.ts";
import { useCellPainting } from "@/components/board/use_cell_painting.ts";
import { usePenInput, type PenInput } from "@/components/board/use_pen_input.ts";

import "./style.css";

export type { PenInput, ZoomControls };

interface Props {
    scene: Scene;
    /** When set, the board is in pen mode (see `PenInput`). */
    pen?: PenInput;
    onPaintStart: (cell: CellId, additive: boolean) => void;
    onPaintMove: (cell: CellId) => void;
    onPaintEnd: () => void;
    /** A double-click or double-tap on a cell. */
    onCellDoubleClick?: (cell: CellId) => void;
    onClearSelection: () => void;
    /** Accessible name for the board. The SVG has no per-cell DOM (see the live region in PuzzlePlayer). */
    label?: string;
    /** Id of an element that describes how to operate the board. */
    describedBy?: string;
    /** Shown in the row under the grid, left of the zoom button. The player puts its timer here. */
    footer?: ReactNode;
    /** A row above the grid, in the same box. It shares the left edge of the grid wherever the board is. */
    header?: ReactNode;
    /**
     * Removes the row under the grid (footer and zoom button).
     * The caller offers zoom elsewhere through `onZoomControls`.
     */
    hideFooter?: boolean;
    /**
     * Shows the footer row (the caller content and the zoom button) in this element, for example the navbar,
     * not under the grid. The row then takes no height from the board, so the grid fills the whole space.
     */
    footerSlot?: HTMLElement | null;
    /** Publishes the zoom actions and state each time they change (null on unmount), for a menu of the caller. */
    onZoomControls?: (controls: ZoomControls | null) => void;
}

export default function Board({
    scene,
    pen,
    onPaintStart,
    onPaintMove,
    onPaintEnd,
    onCellDoubleClick,
    onClearSelection,
    label,
    describedBy,
    footer,
    header,
    hideFooter,
    footerSlot,
    onZoomControls,
}: Props) {
    const painting = useCellPainting({ onPaintStart, onPaintMove, onPaintEnd });
    const {
        view,
        visibleScene,
        boxSize,
        zoomPct,
        zoomRange,
        zoomLocked,
        zoom,
        viewportHandlers,
        containerRef,
        measureRef,
        footerRef,
        headerRef,
    } = useBoardView({
        scene,
        hasHeader: !!header,
        hideFooter: hideFooter || !!footerSlot,
        onZoomControls,
        onSecondTouch: painting.stopPainting,
    });
    const penInput = usePenInput(pen, scene, view);

    // Board units for one screen pixel (the SVG scales the viewBox to fit the box, keeping the aspect ratio).
    const unitsPerPx = boxSize && view ? Math.max(view.width / boxSize.width, view.height / boxSize.height) : 0;
    const viewBox = view ? `${view.left} ${view.top} ${view.width} ${view.height}` : scene.viewBox;

    const svg = (
        <BoardSvg
            scene={scene}
            visibleScene={visibleScene}
            viewBox={viewBox}
            unitsPerPx={unitsPerPx}
            label={label}
            describedBy={describedBy}
            painting={painting}
            penInput={penInput}
            hasPen={!!pen}
            onClearSelection={onClearSelection}
            onCellDoubleClick={onCellDoubleClick}
        />
    );

    const zoomFooter = (
        <ZoomFooter
            footerRef={footerRef}
            percent={zoomPct}
            minPercent={zoomRange.min}
            maxPercent={zoomRange.max}
            locked={zoomLocked}
            onZoomIn={zoom.zoomIn}
            onZoomOut={zoom.zoomOut}
            onZoomToPercent={zoom.zoomToPercent}
            onFit={zoom.fit}
            onToggleLock={zoom.toggleLock}
        >
            {footer}
        </ZoomFooter>
    );

    return (
        // .board-measure is the region that fills the flex space and is never capped.
        // .board-wrap has exactly the size boxSize and is centered horizontally
        // (aligned to the top, not centered vertically; see board.css) within it.
        // It grows to fill the available space, whatever the size of the grid.
        // It shrinks to fit small puzzles and does not force a box that is mostly empty.
        // It tracks the size of .board-measure through a ResizeObserver.
        // So it does not freeze at the size available on first mount.
        <div className="board-measure" ref={measureRef}>
            <div className="board-wrap" style={boxSize ? { width: boxSize.width } : undefined}>
                {header && (
                    <div className="board-header" ref={headerRef}>
                        {header}
                    </div>
                )}
                <div
                    className="board-viewport"
                    ref={containerRef}
                    style={boxSize ? { height: boxSize.height } : undefined}
                    onContextMenu={(e) => e.preventDefault()}
                    {...viewportHandlers}
                >
                    {svg}
                </div>
                {!hideFooter && !footerSlot && zoomFooter}
                {!hideFooter && footerSlot && createPortal(zoomFooter, footerSlot)}
            </div>
        </div>
    );
}
