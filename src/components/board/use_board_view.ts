import { useCallback, useMemo, useRef, useState } from "react";

import { useSettings } from "@/hooks/use_settings.ts";
import type { Scene } from "@/components/board/scene.ts";
import { cullToViewport } from "@/components/board/board_math.ts";
import {
    fitView,
    maxZoomScale,
    MIN_ZOOM,
    ZOOM_STEP,
    zoomViewAt,
    type ViewportRect,
} from "@/components/board/virtualize.ts";
import { useBoxFit } from "@/components/board/use_box_fit.ts";
import { usePointerGestures } from "@/components/board/use_pointer_gestures.ts";
import { usePublishedZoom, useWheelZoom, type ZoomControls } from "@/components/board/use_zoom_controls.ts";

export type { ZoomControls };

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
    const boxSize = useBoxFit(scene, { hasHeader, hideFooter }, measureRef, footerRef, headerRef, setView, setZoomPct);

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

    usePublishedZoom(
        onZoomControls,
        { percent: zoomPct, range: zoomRange, locked: zoomLocked },
        { zoomIn, zoomOut, fit, toggleLock },
    );
    useWheelZoom(containerRef, zoomLocked, applyZoom);
    const viewportHandlers = usePointerGestures({
        scene,
        view,
        setView,
        setZoomPct,
        containerRef,
        zoomLocked,
        onSecondTouch,
    });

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
        viewportHandlers,
    };
}
