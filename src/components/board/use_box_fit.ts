import { useLayoutEffect, useState, type Dispatch, type RefObject, type SetStateAction } from "react";

import type { Scene } from "@/components/board/scene.ts";
import { clampView, maxZoomScale, MIN_ZOOM, type ViewportRect } from "@/components/board/virtualize.ts";

// Space kept free against window.innerWidth/innerHeight when the fit is clamped.
// This keeps the box away from the edge of the browser viewport.
const EDGE_MARGIN = 16;

// A board whose fitted height is under this share of the available height gets a box that fills it, and opens zoomed in (see fit below).
const STRIP_FILL_RATIO = 0.6;

// Matches the `.board-wrap { gap }` in board.css. The footer row is below the grid in the same wrap.
// This gap and the height of the row come out of the height budget.
export const FOOTER_GAP = 8;

/** The on-screen size of the wrap/viewport box. It is a stable canvas.
 *  The view pans and zooms *within* it. The box does not resize each time the player zooms.
 *  It does track the space available in .board-measure through a ResizeObserver.
 *  It stays null until the first measurement runs. It also sets the first view and its zoom percent. */
export function useBoxFit(
    scene: Scene,
    layout: { hasHeader: boolean; hideFooter: boolean | undefined },
    measureRef: RefObject<HTMLElement | null>,
    footerRef: RefObject<HTMLElement | null>,
    headerRef: RefObject<HTMLElement | null>,
    setView: Dispatch<SetStateAction<ViewportRect | null>>,
    setZoomPct: (percent: number) => void,
) {
    const { hasHeader, hideFooter } = layout;
    const [boxSize, setBoxSize] = useState<{ width: number; height: number } | null>(null);

    useLayoutEffect(() => {
        const el = measureRef.current;
        if (!el) return;
        let firstFit = true;

        // Not fitView() here. fitView() letterboxes the viewBox to the aspect ratio of the *measured*
        // container. That is correct when the box has a fixed external shape
        // (for example, a later manual "Fit to screen").
        // Here the shape of the box is *derived* from the scene (below).
        // So the starting view is the bounding box of the scene, with no letterbox to
        // a container aspect ratio that the box does not keep.
        const fit = () => {
            const rect = el.getBoundingClientRect();
            // The *measured* size of .board-measure was not independent of its own children, as intended.
            // A logging run confirmed it. Every resize tick reported a size bigger than the last,
            // by about the same amount, each time Board.tsx set boxSize on the elements inside it.
            // This is a feedback loop, not a one-off misread.
            // The exact mechanism is unknown. The bounds of the window are a ceiling
            // that nothing can legitimately exceed. So clamp against them and do not trust
            // the size from flex outright. This caps the loop whatever the cause.
            const width = Math.min(rect.width, window.innerWidth - rect.left - EDGE_MARGIN);
            // The window limits the height, not the space left below the top of the board.
            // On a scrolling (phone) page the board can start below the fold.
            // Then "what is left" would shrink it to a thumbnail (it measured 182px of 374).
            const height = Math.min(rect.height, window.innerHeight - EDGE_MARGIN);
            if (width <= 0 || height <= 0) return;
            // The footer row is below the grid in the same wrap (see FOOTER_GAP).
            // Its height does not depend on the board size.
            // So it is safe (not circular) to measure it and subtract it from the budget.
            // A footer that is hidden, or shown in another element (the navbar), takes no height from the board.
            const footerHeight = hideFooter ? 0 : (footerRef.current?.getBoundingClientRect().height ?? 0);
            // The header row above the grid (when given) comes out of the budget in the same way.
            const headerHeight = headerRef.current ? headerRef.current.getBoundingClientRect().height + FOOTER_GAP : 0;
            const viewportHeight = height - footerHeight - headerHeight - (hideFooter ? 0 : FOOTER_GAP);
            if (width <= 0 || viewportHeight <= 0) return;
            const scale = Math.max(Math.min(width / scene.width, viewportHeight / scene.height), MIN_ZOOM);
            // A very wide (or tall) board fitted to the window is a thin strip. A box that tight leaves
            // the zoom nothing to work with: zoomed in, the player would see a sliver of the grid. So such a board
            // gets a box that fills the available space and sits letterboxed inside it at fit.
            // A small puzzle, or one that nearly fills the space, keeps the tight box.
            const strip = scale < maxZoomScale(0) && scene.height * scale < viewportHeight * STRIP_FILL_RATIO;
            const box = strip
                ? { width, height: viewportHeight }
                : { width: scene.width * scale, height: scene.height * scale };
            setBoxSize(box);
            if (!firstFit) {
                // The canvas changed shape. Keep the zoom and the centre, and match the view to the new aspect.
                // A box that is not a strip has the aspect of the scene. So a view that a strip made tall or wide
                // goes back to the aspect of the scene. Without this, the grid stays small inside the box.
                setView((v) => {
                    if (!v) return v;
                    const height = (v.width * box.height) / box.width;
                    const top = v.top + (v.height - height) / 2;
                    return clampView({ ...v, top, height }, scene.width, scene.height);
                });
                return;
            }
            firstFit = false;
            // A strip opens at the scale where its short side fills the box, from its start. That is a readable
            // zoom, and the player pans along the long side. "Fit" still shows the whole board.
            const start: ViewportRect = strip
                ? { left: 0, top: 0, width: (scene.height * box.width) / box.height, height: scene.height }
                : { left: 0, top: 0, width: scene.width, height: scene.height };
            setView(clampView(start, scene.width, scene.height));
            // 100% = the whole board fits in the view, always. It is not the achieved physical scale.
            // That scale changes with screen size, DPI, and cell size. It had no stable meaning to the player
            // (a baseline fit read "169%" on one window and a different value on another).
            // Every other zoom % below has the same definition: scene.width / view.width * 100.
            setZoomPct(strip ? Math.round((scene.width / start.width) * 100) : 100);
        };

        fit();
        window.addEventListener("resize", fit);

        if (typeof ResizeObserver === "undefined") {
            // Not available in every test/legacy env. The initial fit above still runs.
            return () => window.removeEventListener("resize", fit);
        }
        const observer = new ResizeObserver(fit);
        observer.observe(el);
        return () => {
            window.removeEventListener("resize", fit);
            observer.disconnect();
        };
        // Runs again only if the scene changes (a different puzzle). PuzzlePlayer
        // remounts Board for each puzzle, so in practice this runs on mount only.
    }, [scene.width, scene.height, hideFooter, hasHeader, measureRef, footerRef, headerRef, setView, setZoomPct]);

    return boxSize;
}
