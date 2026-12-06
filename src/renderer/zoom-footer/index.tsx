import { useId, useState, type ReactNode, type Ref } from "react";
import { Lock, Maximize, Unlock, ZoomIn, ZoomOut } from "lucide-react";
import Button from "@/components/ui/button/index.tsx";

/** The slider has this many positions. It is spaced by ratio, not evenly: a step is the same share of the level. */
const SLIDER_STEPS = 1000;

const toPosition = (pct: number, min: number, max: number): number =>
    max <= min ? 0 : Math.round((Math.log(Math.max(pct, min) / min) / Math.log(max / min)) * SLIDER_STEPS);

const fromPosition = (pos: number, min: number, max: number): number => min * Math.pow(max / min, pos / SLIDER_STEPS);

interface Props {
    footerRef: Ref<HTMLDivElement>;
    /** Shown left of the zoom button. The player puts its timer here. */
    children?: ReactNode;
    percent: number;
    /** The levels the view can reach on this board. The slider spans exactly this range. */
    minPercent: number;
    maxPercent: number;
    locked: boolean;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onZoomToPercent: (pct: number) => void;
    onFit: () => void;
    onToggleLock: () => void;
}

/** The row under the grid: caller content, the zoom button, and the zoom panel that the button opens. */
export default function ZoomFooter({
    footerRef,
    children,
    percent,
    minPercent,
    maxPercent,
    locked,
    onZoomIn,
    onZoomOut,
    onZoomToPercent,
    onFit,
    onToggleLock,
}: Props) {
    const zoomPanelId = `cpr-zq3m-zoom-${useId().replace(/:/g, "")}`;
    const [open, setOpen] = useState(false);
    return (
        <div className="board-footer" ref={footerRef}>
            <div className="board-footer-content">{children}</div>
            <Button
                variant="flat"
                className="board-zoom-toggle"
                type="button"

                aria-expanded={open}
                aria-controls={zoomPanelId}
                aria-label={`${percent}% zoom controls`}
                onClick={() => setOpen((o) => !o)}
            >
                {locked ? <Lock size={16} /> : <ZoomIn size={16} />}
                <span className="board-zoom-toggle-level">{percent}%</span>
            </Button>
            <div
                className="board-zoom-toolbar"
                id={zoomPanelId}
                hidden={!open}
                onKeyDown={(e) => {
                    if (e.key === "Escape" && open) {
                        e.stopPropagation();
                        setOpen(false);
                    }
                }}
            >
                <button
                    type="button"
                    className={`btn btn-sm ${locked ? "active" : ""}`}
                    onClick={onToggleLock}
                    aria-pressed={locked}
                    aria-label={locked ? "Unlock zoom (currently locked)" : "Lock zoom at its current level"}
                >
                    {locked ? <Lock size={16} /> : <Unlock size={16} />}
                </button>
                <Button
                    size="sm"
                    type="button"

                    onClick={onZoomOut}
                    aria-label="Zoom out"
                    disabled={locked}
                >
                    <ZoomOut size={16} />
                </Button>
                <input
                    type="range"
                    className="board-zoom-slider"
                    min={0}
                    max={SLIDER_STEPS}
                    step={1}
                    value={toPosition(percent, minPercent, maxPercent)}
                    onChange={(e) => onZoomToPercent(fromPosition(Number(e.target.value), minPercent, maxPercent))}
                    aria-label="Zoom level"
                    disabled={locked}
                />
                <span className="board-zoom-level">{percent}%</span>
                <Button size="sm" type="button" onClick={onZoomIn} aria-label="Zoom in" disabled={locked}>
                    <ZoomIn size={16} />
                </Button>
                <Button
                    size="sm"
                    type="button"

                    onClick={onFit}
                    aria-label="Fit whole board to screen"
                    title="Fit whole board to screen"
                    disabled={locked}
                >
                    <Maximize size={16} />
                </Button>
            </div>
        </div>
    );
}
