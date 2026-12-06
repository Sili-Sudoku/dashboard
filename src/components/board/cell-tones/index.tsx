import { memo, type PointerEvent as ReactPointerEvent } from "react";

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { CellShape, Scene } from "@/components/board/scene.ts";

interface CellBackgroundProps {
    cell: CellId;
    x: number;
    y: number;
    size: number;
    tone: CellShape["tone"];
    handleDown: (cell: CellId) => (e: ReactPointerEvent) => void;
    handleEnter: (cell: CellId) => (e: ReactPointerEvent<SVGRectElement>) => void;
    handleMove: (cell: CellId) => (e: ReactPointerEvent<SVGRectElement>) => void;
    onDoubleClick?: (cell: CellId) => void;
}

/** The touch target and tone fill of one cell. A board has thousands, and a keystroke changes one or two of them.
 *  All props are numbers, strings and stable functions, so `memo` skips every cell that did not change. */
const CellBackground = memo(function CellBackground(props: CellBackgroundProps) {
    const { cell, x, y, size, tone, handleDown, handleEnter, handleMove, onDoubleClick } = props;
    return (
        <rect
            className={`cell-bg cell-${tone}`}
            x={x}
            y={y}
            width={size}
            height={size}
            onPointerDown={handleDown(cell)}
            onDoubleClick={() => onDoubleClick?.(cell)}
            onPointerEnter={handleEnter(cell)}
            onPointerMove={handleMove(cell)}
        />
    );
});

/** What lies under the grid: the tone fill of each cell, the hatch of invalid cells, the colour marks of the
 *  player, and the same-value highlight. */
export default function CellTones({
    cells,
    hatchId,
    handleDown,
    handleEnter,
    handleMove,
    onDoubleClick,
}: {
    cells: Scene["cells"];
    hatchId: string;
    handleDown: CellBackgroundProps["handleDown"];
    handleEnter: CellBackgroundProps["handleEnter"];
    handleMove: CellBackgroundProps["handleMove"];
    onDoubleClick?: (cell: CellId) => void;
}) {
    return (
        <>
            {/* cell tones */}
            {cells.map((c) => (
                <CellBackground
                    key={c.cell}
                    cell={c.cell}
                    x={c.x}
                    y={c.y}
                    size={c.size}
                    tone={c.tone}
                    handleDown={handleDown}
                    handleEnter={handleEnter}
                    handleMove={handleMove}
                    onDoubleClick={onDoubleClick}
                />
            ))}

            <g pointerEvents="none">
                {cells
                    .filter((c) => c.tone !== "normal")
                    .map((c) => (
                        <rect
                            key={`hatch-${c.cell}`}
                            x={c.x}
                            y={c.y}
                            width={c.size}
                            height={c.size}
                            fill={`url(#${hatchId})`}
                        />
                    ))}
            </g>

            {/* colour marks: the own colouring of cells by the player, under the grid and
                digits. One mark fills the cell. Several marks split it into even vertical
                stripes. SudokuPad splits it into wedges. Stripes keep it simple. */}
            <g pointerEvents="none">
                {cells.flatMap((c) =>
                    c.marks.map((mark, i) => (
                        <rect
                            key={`mark-${c.cell}-${mark.position}`}
                            x={c.x + (c.size * i) / c.marks.length}
                            y={c.y}
                            width={c.size / c.marks.length}
                            height={c.size}
                            fill={mark.color}
                            className="cell-mark"
                        />
                    )),
                )}
            </g>

            {/* same-value highlight: a soft wash over matching cells, under the grid and
                digits. It is separate from the tone fill and the selection ring */}
            <g pointerEvents="none">
                {cells
                    .filter((c) => c.sameValue)
                    .map((c) => (
                        <rect
                            key={`same-${c.cell}`}
                            className="cell-same"
                            x={c.x}
                            y={c.y}
                            width={c.size}
                            height={c.size}
                        />
                    ))}
            </g>
        </>
    );
}
