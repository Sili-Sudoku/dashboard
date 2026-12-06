import {
    useRef,
    type PointerEvent as ReactPointerEvent,
    type Dispatch,
    type RefObject,
    type SetStateAction,
} from "react";

import type { Scene } from "@/components/board/scene.ts";
import { panView, zoomViewAt, type ViewportRect } from "@/components/board/virtualize.ts";

/** Pan with the middle or right button, and pan and pinch with two fingers on a touchscreen. */
export function usePointerGestures({
    scene,
    view,
    setView,
    setZoomPct,
    containerRef,
    zoomLocked,
    onSecondTouch,
}: {
    scene: Scene;
    view: ViewportRect | null;
    setView: Dispatch<SetStateAction<ViewportRect | null>>;
    setZoomPct: (percent: number) => void;
    containerRef: RefObject<HTMLElement | null>;
    zoomLocked: boolean;
    onSecondTouch: () => void;
}) {
    const panningFrom = useRef<{ x: number; y: number } | null>(null);
    // Two-finger touch pan/zoom. A touchscreen has no middle or right
    // button for the desktop pan below. One finger already drives the cell-selection drag.
    // So this follows the convention of maps and photo viewers: a second finger pans and pinch-zooms.
    const activeTouches = useRef(new Map<number, { x: number; y: number }>());
    const pinchAnchor = useRef<{ x: number; y: number; dist: number } | null>(null);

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
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: stopPanning,
        onPointerLeave: stopPanning,
        onPointerDownCapture: handleTouchDownCapture,
        onPointerMoveCapture: handleTouchMoveCapture,
        onPointerUpCapture: handleTouchUpCapture,
        onPointerCancelCapture: handleTouchUpCapture,
    };
}
