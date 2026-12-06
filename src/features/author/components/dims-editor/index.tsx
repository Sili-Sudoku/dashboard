import { GridGeometry, describeGeometry } from "@/engine/runtime/geometry.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

import DimInput from "../dim-input/index.tsx";

interface GridDims {
    width: number;
    height: number;
    boxWidth: number;
    boxHeight: number;
}

const DEFAULT_DIMS: GridDims = { width: 9, height: 9, boxWidth: 3, boxHeight: 3 };

/** The real box size that a grid resolves to, with the sqrt-based default.
 *  So the dimension inputs always show the real applied value and never a silent guess. */
const readDims = (def: PuzzleDefinition | undefined): GridDims | undefined => {
    if (!def) return undefined;
    try {
        if (def.geometry.type !== "grid") return undefined;
        const geometry = new GridGeometry(def.geometry);
        return {
            width: geometry.width,
            height: geometry.height,
            boxWidth: geometry.boxWidth,
            boxHeight: geometry.boxHeight,
        };
    } catch {
        return undefined;
    }
};

/** The inputs for the size of the grid and of its boxes. `onChange` gets the new puzzle JSON. */
export default function DimsEditor({
    def,
    onChange,
}: {
    def: PuzzleDefinition | undefined;
    onChange: (json: string) => void;
}) {
    const dims = readDims(def) ?? DEFAULT_DIMS;

    const setDims = (patch: Partial<GridDims>) => {
        if (!def) return;
        const next = { ...dims, ...patch };
        if (Object.values(next).some((n) => !Number.isFinite(n))) return;

        // A change of the box shape regroups the cells that must be mutually different.
        // An existing solution was solved for the old shape only.
        // So it is not only stale. It is almost certainly wrong.
        // Drop it. Do not leave the JSON with a "rule" that the buttons no longer agree with.
        const boxChanged = next.boxWidth !== dims.boxWidth || next.boxHeight !== dims.boxHeight;
        const updated: PuzzleDefinition = {
            ...def,
            geometry: { type: "grid", ...next },
        };
        if (boxChanged) delete updated.solution;
        onChange(JSON.stringify(updated, null, 2));
    };

    if (def?.geometry.type === "composite")
        return (
            <p className="author-hint">
                This puzzle has several grids in one space ({describeGeometry(def.geometry)}). Edit the layout in the
                JSON.
            </p>
        );
    return (
        <div className="author-dims">
            <div className="author-dims-group" role="group" aria-labelledby="author-dims-grid">
                <span id="author-dims-grid" className="author-dims-label">
                    Grid
                </span>
                <DimInput label="Width" value={dims.width} onCommit={(n) => setDims({ width: n })} />
                <span className="author-dims-x" aria-hidden="true">
                    ×
                </span>
                <DimInput label="Height" value={dims.height} onCommit={(n) => setDims({ height: n })} />
            </div>
            <div className="author-dims-group" role="group" aria-labelledby="author-dims-box">
                <span id="author-dims-box" className="author-dims-label">
                    Box
                </span>
                <DimInput label="Box width" value={dims.boxWidth} onCommit={(n) => setDims({ boxWidth: n })} />
                <span className="author-dims-x" aria-hidden="true">
                    ×
                </span>
                <DimInput label="Box height" value={dims.boxHeight} onCommit={(n) => setDims({ boxHeight: n })} />
            </div>
        </div>
    );
}
