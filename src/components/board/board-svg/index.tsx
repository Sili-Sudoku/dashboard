import { useId } from "react";

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Scene } from "@/components/board/scene.ts";
import CellOverlays from "@/components/board/cell-overlays/index.tsx";
import CellTones from "@/components/board/cell-tones/index.tsx";
import GridLayers from "@/components/board/grid-layers/index.tsx";
import PenLayer from "@/components/board/pen-layer/index.tsx";
import ValuesLayer from "@/components/board/values-layer/index.tsx";
import type { useCellPainting } from "@/components/board/use_cell_painting.ts";
import type { usePenInput } from "@/components/board/use_pen_input.ts";

/** The SVG of the board: its layers from the bottom to the top. `scene` is the whole scene, and `visibleScene` has
 *  only what lies in the view. */
export default function BoardSvg({
    scene,
    visibleScene,
    viewBox,
    unitsPerPx,
    label,
    describedBy,
    painting,
    penInput,
    hasPen,
    onClearSelection,
    onCellDoubleClick,
}: {
    scene: Scene;
    visibleScene: Scene;
    viewBox: string;
    unitsPerPx: number;
    label?: string;
    describedBy?: string;
    painting: ReturnType<typeof useCellPainting>;
    penInput: ReturnType<typeof usePenInput>;
    hasPen: boolean;
    onClearSelection: () => void;
    onCellDoubleClick?: (cell: CellId) => void;
}) {
    const hatchId = `cpr-k7vq-hatch-${useId().replace(/:/g, "")}`;
    return (
        <svg
            className="board"
            viewBox={viewBox}
            width="100%"
            height="100%"
            role="group"
            aria-label={label}
            aria-describedby={describedBy}
            tabIndex={0}
            onPointerUp={painting.stopPainting}
            onPointerLeave={painting.stopPainting}
        >
            <rect
                x={0}
                y={0}
                width={scene.width}
                height={scene.height}
                fill="var(--surface)"
                onPointerDown={onClearSelection}
            />

            <defs>
                {/* A hatch on top of the tint marks violated or invalid cells. So "wrong" does not
                    depend on telling two colours apart. */}
                <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="6" stroke="var(--violated-line)" strokeWidth="1.5" opacity="0.4" />
                </pattern>
            </defs>

            <CellTones
                cells={visibleScene.cells}
                hatchId={hatchId}
                handleDown={painting.handleCellDown}
                handleEnter={painting.handleCellEnter}
                handleMove={painting.handleCellMove}
                onDoubleClick={onCellDoubleClick}
            />
            <GridLayers lines={visibleScene.gridLines} shapes={visibleScene.shapes} unitsPerPx={unitsPerPx} />
            <CellOverlays cells={visibleScene.cells} selectionOutline={visibleScene.selectionOutline} />

            <ValuesLayer cells={visibleScene.cells} />

            {/* pen layer: the lines and X/O marks of the player over everything, and also
                the stroke that is being drawn now */}
            <PenLayer
                scene={scene}
                shapes={visibleScene.pen}
                draft={penInput.penDraft}
                erasing={penInput.erasingPieces}
            />
            {hasPen && (
                <rect
                    className="pen-surface"
                    x={0}
                    y={0}
                    width={scene.width}
                    height={scene.height}
                    fill="transparent"
                    onPointerDown={penInput.penDown}
                    onPointerMove={penInput.penMove}
                    onPointerUp={penInput.penUp}
                    onPointerCancel={penInput.penCancel}
                />
            )}
        </svg>
    );
}
