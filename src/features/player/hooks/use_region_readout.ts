import { useEffect, useState, type RefObject } from "react";

import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import { createGeometry, regionKind } from "@/engine/runtime/geometry.ts";
import type { Scene } from "@/components/board/scene.ts";

import { describeRegion, type ReadKind } from "../describe_cell.ts";

/** R, C, B and G read aloud the row, column and box of the cursor, and the givens of the whole board.
 *  This is the screen-reader overview (there is no per-cell DOM to browse).
 *  An alternating zero-width suffix makes the same key pressed twice announce again. */
export const useRegionReadout = (rootRef: RefObject<HTMLElement | null>, puzzle: CompiledPuzzle, scene: Scene) => {
    const [readout, setReadout] = useState("");
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const geometry = createGeometry(puzzle.geometry);
        const kinds: Record<string, ReadKind> = { r: "row", c: "col", b: "box", g: "givens" };
        const onKeyDown = (e: KeyboardEvent) => {
            const kind = kinds[e.key.toLowerCase()];
            const target = e.target as HTMLElement | null;
            if (!kind || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable))
                return;
            const cursor = scene.cells.find((c) => c.ring === "cursor")?.cell;
            const selector = cursor
                ? geometry.regionSelectors.find(
                      (s) => regionKind(s) === kind && geometry.resolveRegion(s)?.includes(cursor),
                  )
                : undefined;
            const region = selector ? { selector, cells: geometry.resolveRegion(selector) ?? [] } : undefined;
            const text = describeRegion(kind, scene.cells, region);
            setReadout((prev) => (prev === text ? `${text}\u200b` : text));
        };
        root.addEventListener("keydown", onKeyDown);
        return () => root.removeEventListener("keydown", onKeyDown);
    }, [rootRef, puzzle.geometry, scene.cells]);
    return readout;
};
