import type { Scene } from "@/components/board/scene.ts";

/** What lies over the grid and the constraint graphics: the fog, and the ring and outline of the selection. */
export default function CellOverlays({
    cells,
    selectionOutline,
}: {
    cells: Scene["cells"];
    selectionOutline: Scene["selectionOutline"];
}) {
    return (
        <>
            {/* fog: an opaque cover for each cell that is still hidden. It is painted after the grid
                lines and constraint graphics, so neither shows through. This is simpler
                than to make every shape kind aware of cells. It is layered
                before the ring and digit groups below. So the selection and typing
                of the player (see scene.ts) still show on top of the fog. */}
            <g className="fog" pointerEvents="none">
                {cells
                    .filter((c) => c.hidden)
                    .map((c) => (
                        <rect
                            key={`fog-${c.cell}`}
                            className="cell-fog"
                            x={c.x}
                            y={c.y}
                            width={c.size}
                            height={c.size}
                        />
                    ))}
            </g>

            {/* selection/cursor ring, layered above the tone fill. So a click still
                shows feedback on a violated or invalid cell */}
            <g className="rings" pointerEvents="none">
                {cells
                    .filter((c) => c.ring === "cursor")
                    .map((c) => {
                        const inset = c.size * 0.05;
                        return (
                            <rect
                                key={`ring-${c.cell}`}
                                className={`cell-ring cell-ring-${c.ring}`}
                                x={c.x + inset}
                                y={c.y + inset}
                                width={c.size - inset * 2}
                                height={c.size - inset * 2}
                            />
                        );
                    })}
                {selectionOutline.map(([a, b], i) => (
                    <line key={`sel-${i}`} className="selection-outline" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                ))}
            </g>
        </>
    );
}
