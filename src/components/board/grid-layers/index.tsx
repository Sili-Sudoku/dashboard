import { memo } from "react";

import type { Scene } from "@/components/board/scene.ts";
import ShapeNode from "@/components/board/shape-node/index.tsx";

/** The least width, in screen pixels, of a grid line. Board units shrink with the zoom, so on a board of 36 grids
 *  that fits the window (about a sixth of its natural size) a plain width of 1 or 3 is far below one pixel.
 *  Then the lines blur away, and the cells and boxes cannot be told apart. */
const MIN_THIN_LINE_PX = 1;
const MIN_MAJOR_LINE_PX = 2;

/** The grid lines and the constraint graphics do not change when a digit is typed. The scene hands over the same
 *  lists then, so `memo` skips the hundreds of elements instead of drawing them again for each keystroke. */
const GridLines = memo(function GridLines({ lines, unitsPerPx }: { lines: Scene["gridLines"]; unitsPerPx: number }) {
    return lines.map((l, i) => {
        const major = l.weight >= 3;
        return (
            <line
                key={i}
                x1={l.points[0].x}
                y1={l.points[0].y}
                x2={l.points[1].x}
                y2={l.points[1].y}
                stroke={major ? "var(--line-strong)" : "var(--line)"}
                strokeWidth={Math.max(l.weight, (major ? MIN_MAJOR_LINE_PX : MIN_THIN_LINE_PX) * unitsPerPx)}
            />
        );
    });
});

const Shapes = memo(function Shapes({ shapes }: { shapes: Scene["shapes"] }) {
    return shapes.map((s, i) => <ShapeNode key={i} shape={s} />);
});

/** The grid and box lines, and the constraint graphics. */
export default function GridLayers({
    lines,
    shapes,
    unitsPerPx,
}: {
    lines: Scene["gridLines"];
    shapes: Scene["shapes"];
    unitsPerPx: number;
}) {
    return (
        <>
            {/* grid + box lines, drawn before constraint graphics. So a dot or marker
                on a cell boundary (kropki, XV, ...) is not painted over by
                the line under it */}
            <g className="grid" pointerEvents="none">
                <GridLines lines={lines} unitsPerPx={unitsPerPx} />
            </g>

            {/* constraint graphics below digits */}
            <g className="shapes" pointerEvents="none">
                <Shapes shapes={shapes} />
            </g>
        </>
    );
}
