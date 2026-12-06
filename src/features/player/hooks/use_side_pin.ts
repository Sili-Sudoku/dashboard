import { useLayoutEffect, type RefObject } from "react";

/** Sidebar geometry shared with style.css (.pp-side width and right edge), and the gap beside the grid. */
const SIDE_WIDTH = 340;
const SIDE_EDGE = 19;
const SIDE_GAP = 28;

/** Pins the docked sidebar to the grid. It sets the CSS variables --pp-side-top, --pp-side-bottom and --pp-side-left
 *  on the root of the player. */
export const useSidePin = (rootRef: RefObject<HTMLElement | null>, boardColRef: RefObject<HTMLElement | null>) => {
    // Large boards: the sidebar is position:fixed, so it never moves when the page scrolls.
    // (A sticky sidebar first has to catch up past the header and title, and that looks like the panel moves.)
    // Fixed needs a concrete top offset, and a hardcoded one breaks when the header or title height changes.
    // So measure where the board starts and pin the sidebar there.
    // "Where it starts" is the *grid* (.board-viewport), not the column: the column starts one row higher,
    // at the zoom toolbar, and a pin there put the number pad above the puzzle.
    // If the grid is not in the DOM yet, use the top of the column.
    useLayoutEffect(() => {
        const root = rootRef.current;
        const boardCol = boardColRef.current;
        if (!root || !boardCol) return;
        const viewport = boardCol.querySelector(".board-viewport");
        const sync = () => {
            const rect = (viewport ?? boardCol).getBoundingClientRect();
            root.style.setProperty("--pp-side-top", `${rect.top}px`);
            // The distance from the grid bottom to the window bottom: the docked panel ends level with the grid.
            root.style.setProperty("--pp-side-bottom", `${Math.max(0, window.innerHeight - rect.bottom)}px`);
            // Put the sidebar a fixed gap from the right edge of the grid, not at the edge of the window.
            // So the two look like one unit at any window width.
            // Never go further right than the window edge allows (the stacked layout ignores it).
            const left = Math.min(rect.right + SIDE_GAP, window.innerWidth - SIDE_WIDTH - SIDE_EDGE);
            root.style.setProperty("--pp-side-left", `${left}px`);
        };
        sync();
        window.addEventListener("resize", sync);
        // The fit of Board resizes the grid after this first measure.
        const observer = viewport && typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : undefined;
        if (viewport) observer?.observe(viewport);
        return () => {
            window.removeEventListener("resize", sync);
            observer?.disconnect();
        };
    }, [rootRef, boardColRef]);
};
