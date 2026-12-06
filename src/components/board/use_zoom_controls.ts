import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

import { ZOOM_STEP } from "@/components/board/virtualize.ts";

export interface ZoomControls {
    percent: number;
    /** The lowest and highest percent the view can reach on this board and box. */
    minPercent: number;
    maxPercent: number;
    locked: boolean;
    zoomIn: () => void;
    zoomOut: () => void;
    fit: () => void;
    toggleLock: () => void;
}

/** Publishes the zoom actions and state each time they change (null on unmount), for a menu of the caller. */
export function usePublishedZoom(
    onZoomControls: ((controls: ZoomControls | null) => void) | undefined,
    state: { percent: number; range: { min: number; max: number }; locked: boolean },
    actions: { zoomIn: () => void; zoomOut: () => void; fit: () => void; toggleLock: () => void },
) {
    const { percent, range, locked } = state;
    const zoomPct = percent;
    const zoomRange = range;
    const zoomLocked = locked;
    const { zoomIn, zoomOut, fit, toggleLock } = actions;
    // The latest handlers sit behind a stable surface. So publishing them does not re-fire on every render.
    const zoomActions = useRef({
        zoomIn: () => {},
        zoomOut: () => {},
        fit: () => {},
        toggleLock: () => {},
    });
    useEffect(() => {
        zoomActions.current = { zoomIn, zoomOut, fit, toggleLock };
    });
    useEffect(() => {
        if (!onZoomControls) return;
        onZoomControls({
            percent: zoomPct,
            minPercent: zoomRange.min,
            maxPercent: zoomRange.max,
            locked: zoomLocked,
            zoomIn: () => zoomActions.current.zoomIn(),
            zoomOut: () => zoomActions.current.zoomOut(),
            fit: () => zoomActions.current.fit(),
            toggleLock: () => zoomActions.current.toggleLock(),
        });
        return () => onZoomControls(null);
    }, [onZoomControls, zoomPct, zoomRange, zoomLocked]);
}

/** The wheel zooms the board at the pointer. */
export function useWheelZoom(
    containerRef: RefObject<HTMLElement | null>,
    zoomLocked: boolean,
    applyZoom: (fracX: number, fracY: number, factor: number) => void,
) {
    // The onWheel prop of React is attached passively at the root (for scroll performance,
    // shared with every other wheel listener on the page). So preventDefault() inside it
    // cannot stop the page from scrolling under it. Only a native listener, registered
    // explicitly as non-passive, can zoom without the page scrolling at the same time.
    useLayoutEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const onNativeWheel = (e: WheelEvent) => {
            // Locked: let the wheel event do its normal action (scroll the page).
            // Do not take it for a zoom that does nothing.
            if (zoomLocked) return;
            e.preventDefault();
            const rect = el.getBoundingClientRect();
            const fracX = (e.clientX - rect.left) / rect.width;
            const fracY = (e.clientY - rect.top) / rect.height;
            const factor = Math.pow(ZOOM_STEP, -e.deltaY / 100);
            applyZoom(fracX, fracY, factor);
        };

        el.addEventListener("wheel", onNativeWheel, { passive: false });
        return () => el.removeEventListener("wheel", onNativeWheel);
    }, [containerRef, applyZoom, zoomLocked]);
}
