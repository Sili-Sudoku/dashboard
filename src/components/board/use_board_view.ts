import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type PointerEvent as ReactPointerEvent,
} from "react";

import { useSettings } from "@/hooks/use_settings.ts";
import type { Scene } from "@/components/board/scene.ts";
import { cullToViewport } from "@/components/board/board_math.ts";
import {
    clampView,
    fitView,
    maxZoomScale,
    MIN_ZOOM,
    panView,
    ZOOM_STEP,
    zoomViewAt,
    type ViewportRect,
} from "@/components/board/virtualize.ts";

// Space kept free against window.innerWidth/innerHeight when the fit is clamped.
// This keeps the box away from the edge of the browser viewport.
const EDGE_MARGIN = 16;

// A board whose fitted height is under this share of the available height gets a box that fills it, and opens zoomed in (see fit below).
const STRIP_FILL_RATIO = 0.6;

// Matches the `.board-wrap { gap }` in board.css. The footer row is below the grid in the same wrap.
// This gap and the height of the row come out of the height budget.
export const FOOTER_GAP = 8;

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

interface Options {
    scene: Scene;
    hasHeader: boolean;
    hideFooter: boolean | undefined;
    /** Publishes the zoom actions and state each time they change (null on unmount), for a menu of the caller. */
    onZoomControls?: (controls: ZoomControls | null) => void;
    /** A second finger landed. Whatever a single finger was doing (a selection drag) must stop. */
    onSecondTouch: () => void;
}

/**
 * Everything about what part of the board is visible and how big its box is:
 * the measured box, zoom (wheel, buttons, slider, pinch), pan (middle/right drag, two fingers) and the zoom lock.
 */
export function useBoardView({ scene, hasHeader, hideFooter, onZoomControls, onSecondTouch }: Options) {
    const panningFrom = useRef<{ x: number; y: number } | null>(null);
    // Two-finger touch pan/zoom. A touchscreen has no middle or right
    // button for the desktop pan below. One finger already drives the cell-selection drag.
    // So this follows the convention of maps and photo viewers: a second finger pans and pinch-zooms.
    const activeTouches = useRef(new Map<number, { x: number; y: number }>());
    const pinchAnchor = useRef<{ x: number; y: number; dist: number } | null>(null);

    const containerRef = useRef<HTMLDivElement>(null);
    const measureRef = useRef<HTMLDivElement>(null);
    const footerRef = useRef<HTMLDivElement>(null);
    const headerRef = useRef<HTMLDivElement>(null);
    // The visible rect, in board units. This *is* the viewBox of the SVG. There is no scrolling.
    // Panning and zooming only change this rect, as in the canvas of SudokuPad.
    const [view, setView] = useState<ViewportRect | null>(null);
    const [zoomPct, setZoomPct] = useState(100);
    // Freezes the scale of the view (wheel, +/-, slider, Fit). Panning still works.
    // It helps a player who changes the zoom by accident when they pan a puzzle that has the size they want.
    // It starts from the Settings value and saves to Settings.
    const [settings, setSetting] = useSettings();
    const zoomLocked = settings.zoomLocked;
    // The on-screen size of the wrap/viewport box. It is a stable canvas.
    // The view pans and zooms *within* it. The box does not resize each time the player zooms.
    // It does track the space available in .board-measure through a ResizeObserver (below).
    // It stays unset until the first measurement runs.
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
                if (strip) {
                    setView((v) => {
                        if (!v) return v;
                        const height = (v.width * box.height) / box.width;
                        const top = v.top + (v.height - height) / 2;
                        return clampView({ ...v, top, height }, scene.width, scene.height);
                    });
                }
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
    }, [scene.width, scene.height, hideFooter, hasHeader]);

    // The zoom the view can reach, as the percent shown (scene.width / view.width). zoomViewAt limits the view width
    // to boxWidth/maxZoomScale .. boxWidth/MIN_ZOOM, so the reachable percent depends on the board against its box.
    // A big board reaches far above 300%: one 9x9 grid of the banner is over 1000%.
    const boxWidth = boxSize?.width ?? scene.width;
    const zoomRange = useMemo(
        () => ({
            min: Math.min(100, Math.round(((scene.width * MIN_ZOOM) / boxWidth) * 100)),
            max: Math.max(100, Math.round(((scene.width * maxZoomScale(boxWidth / scene.width)) / boxWidth) * 100)),
        }),
        [scene.width, boxWidth],
    );

    const visibleScene = useMemo(() => cullToViewport(scene, view), [scene, view]);

    const applyZoom = useCallback(
        (fracX: number, fracY: number, factor: number) => {
            if (zoomLocked) return;
            const el = containerRef.current;
            if (!el || !view) return;
            const rect = el.getBoundingClientRect();
            const next = zoomViewAt(
                view,
                scene.width,
                scene.height,
                rect.width,
                fracX,
                fracY,
                factor,
                maxZoomScale(rect.width / scene.width),
            );
            setView(next);
            // scene.width / view.width, not rect.width / view.width (see the mount-fit comment above).
            // This keeps the % of every zoom action relative to "whole board visible",
            // whatever the pixel size of the container.
            setZoomPct(Math.round((scene.width / next.width) * 100));
        },
        [view, scene.width, scene.height, zoomLocked],
    );

    const zoomToPercent = (pct: number) => {
        if (!view) return;
        // Inverse of the display formula above: the view width (in board units) that
        // makes scene.width / viewWidth * 100 equal the % chosen with the slider.
        const targetWidth = (scene.width * 100) / pct;
        applyZoom(0.5, 0.5, view.width / targetWidth);
    };

    const zoomIn = () => applyZoom(0.5, 0.5, ZOOM_STEP);
    const zoomOut = () => applyZoom(0.5, 0.5, 1 / ZOOM_STEP);

    const fit = () => {
        if (zoomLocked) return;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const next = fitView(scene.width, scene.height, rect.width, rect.height);
        setView(next);
        setZoomPct(Math.round((scene.width / next.width) * 100)); // always 100 (see above)
    };

    const toggleLock = () => setSetting("zoomLocked", !zoomLocked);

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
    }, [applyZoom, zoomLocked]);

    // Panning: drag with the middle or right button. So it never competes with
    // the left-button cell-selection drag.
    const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.button !== 1 && e.button !== 2) return;
        e.preventDefault();
        panningFrom.current = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!panningFrom.current || !view) return;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const dx = ((e.clientX - panningFrom.current.x) / rect.width) * view.width;
        const dy = ((e.clientY - panningFrom.current.y) / rect.height) * view.height;
        panningFrom.current = { x: e.clientX, y: e.clientY };
        setView((v) => (v ? panView(v, scene.width, scene.height, -dx, -dy) : v));
    };

    const stopPanning = () => {
        panningFrom.current = null;
    };

    // Tracked at the container level (not for each cell), because the second finger usually
    // lands on a cell. These *Capture handlers run in the capture phase, before the own
    // onPointerDown of that cell (bubble phase).
    // So stopPropagation() here stops a second finger from starting or extending a cell-selection drag.
    const handleTouchDownCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.pointerType !== "touch") return;
        activeTouches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouches.current.size === 2) {
            e.stopPropagation();
            onSecondTouch();
            pinchAnchor.current = null;
        }
    };

    const handleTouchMoveCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!activeTouches.current.has(e.pointerId)) return;
        activeTouches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouches.current.size < 2) return;
        e.stopPropagation();
        const el = containerRef.current;
        const anchor = pinchAnchor.current;
        const [a, b] = [...activeTouches.current.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (!el || !anchor) {
            pinchAnchor.current = { x: mid.x, y: mid.y, dist };
            return;
        }
        const rect = el.getBoundingClientRect();
        const factor = zoomLocked || anchor.dist === 0 ? 1 : dist / anchor.dist;
        const fracX = (mid.x - rect.left) / rect.width;
        const fracY = (mid.y - rect.top) / rect.height;
        // Reads the *pending* view through the updater form, not the `view` closed over at render time.
        // The pointermove events of two fingers often land in the same synchronous burst (no render between).
        // A second setView in that burst would compute from the same stale `view` and silently overwrite the first.
        setView((v) => {
            if (!v) return v;
            const dx = ((mid.x - anchor.x) / rect.width) * v.width;
            const dy = ((mid.y - anchor.y) / rect.height) * v.height;
            const panned = panView(v, scene.width, scene.height, -dx, -dy);
            const next =
                factor === 1 ? panned : zoomViewAt(panned, scene.width, scene.height, rect.width, fracX, fracY, factor);
            setZoomPct(Math.round((scene.width / next.width) * 100));
            return next;
        });
        pinchAnchor.current = { x: mid.x, y: mid.y, dist };
    };

    const handleTouchUpCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.pointerType !== "touch") return;
        activeTouches.current.delete(e.pointerId);
        if (activeTouches.current.size < 2) pinchAnchor.current = null;
    };

    return {
        containerRef,
        measureRef,
        footerRef,
        headerRef,
        view,
        visibleScene,
        boxSize,
        zoomPct,
        zoomRange,
        zoomLocked,
        zoom: { zoomIn, zoomOut, zoomToPercent, fit, toggleLock },
        viewportHandlers: {
            onPointerDown: handlePointerDown,
            onPointerMove: handlePointerMove,
            onPointerUp: stopPanning,
            onPointerLeave: stopPanning,
            onPointerDownCapture: handleTouchDownCapture,
            onPointerMoveCapture: handleTouchMoveCapture,
            onPointerUpCapture: handleTouchUpCapture,
            onPointerCancelCapture: handleTouchUpCapture,
        },
    };
}
