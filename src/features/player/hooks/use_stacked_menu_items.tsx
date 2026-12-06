import { Lock, Maximize, Timer, Unlock, ZoomIn, ZoomOut } from "lucide-react";

import type { ZoomControls } from "@/components/board/index.tsx";
import type { MenuItem } from "@/components/ui/overflow-menu/index.tsx";

import { formatElapsed } from "../format_elapsed.ts";

/** Stacked (phone, tablet) layouts have no room for a row under the grid.
 *  The timer and the zoom controls are in the "⋯" menu of the pad instead (pinch still zooms directly). */
export const useStackedMenuItems = (stacked: boolean, elapsedMs: number, zoom: ZoomControls | null): MenuItem[] =>
    stacked
        ? [
              {
                  label: formatElapsed(elapsedMs),
                  icon: <Timer size={16} />,
                  info: true,
                  onSelect: () => undefined,
              },
              ...(zoom
                  ? [
                        { label: "Zoom in", icon: <ZoomIn size={16} />, onSelect: zoom.zoomIn },
                        { label: "Zoom out", icon: <ZoomOut size={16} />, onSelect: zoom.zoomOut },
                        { label: "Fit to screen", icon: <Maximize size={16} />, onSelect: zoom.fit },
                        {
                            label: zoom.locked ? "Unlock zoom" : "Lock zoom",
                            icon: zoom.locked ? <Unlock size={16} /> : <Lock size={16} />,
                            onSelect: zoom.toggleLock,
                        },
                    ]
                  : []),
          ]
        : [];
