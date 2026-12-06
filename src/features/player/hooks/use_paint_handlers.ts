import { useCallback } from "react";

import type { CellId } from "@/engine/runtime/geometry.ts";
import type { PuzzleSession } from "@/engine/runtime/session.ts";

/** The handlers that the board calls for a click or a drag. They are stable functions,
 *  because the board skips a cell whose props did not change. */
export const usePaintHandlers = (session: PuzzleSession, onSelectionEnd: (() => void) | undefined) => {
    const onPaintStart = useCallback(
        (cell: CellId, add: boolean) => {
            session.select(cell, add ? "toggle" : "replace");
        },
        [session],
    );
    const onPaintMove = useCallback(
        (cell: CellId) => {
            session.select(cell, "add");
        },
        [session],
    );
    const onPaintEnd = useCallback(() => onSelectionEnd?.(), [onSelectionEnd]);
    const onCellDoubleClick = useCallback(() => session.highlightMatches(), [session]);
    return { onPaintStart, onPaintMove, onPaintEnd, onCellDoubleClick };
};
