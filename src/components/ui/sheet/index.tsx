import type { ReactNode } from "react";
import { X } from "lucide-react";

import { useFocusTrap } from "@/hooks/use_focus_trap.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";

interface Props {
    title: string;
    /** A second line under the title (a state, for example). */
    subtitle?: string;
    /** The page behind stays in sight and answers taps: no dark cover, and focus can leave. Default: a modal sheet. */
    docked?: boolean;
    /** On a wide screen, show it as a dialog in the middle. On a phone it still rises from the bottom. */
    centered?: boolean;
    /** A button in the place of the X (the X is the default). It must close the sheet. `null` gives no button. */
    action?: ReactNode;
    /** A row under the text, in sight while the text scrolls. */
    footer?: ReactNode;
    /** For the styles of the user of the sheet. */
    className?: string;
    children: ReactNode;
    onClose: () => void;
}

/**
 * A panel that rises from the bottom edge of the screen, over the page. The user opens it with a button and
 * closes it with the X, with Escape, or (not when docked) with a tap on the dark part around it. It holds reference text that
 * must not take space on the page itself. Focus stays inside it while it is open, as in a dialog.
 */
export default function Sheet({
    title,
    subtitle,
    docked = false,
    centered = false,
    action,
    footer,
    className = "",
    children,
    onClose,
}: Props) {
    const { ref, onKeyDown } = useFocusTrap<HTMLDivElement>(true);
    return (
        <div
            className={`sheet-backdrop${docked ? " docked" : ""}${centered ? " centered" : ""}`}
            onClick={docked ? undefined : onClose}
        >
            <div
                className={`sheet ${className}`}
                role="dialog"
                aria-modal={!docked}
                aria-label={title}
                tabIndex={-1}
                ref={ref}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    if (e.key === "Escape") onClose();
                    if (!docked) onKeyDown(e);
                }}
            >
                <div className="sheet-head">
                    <div>
                        <h3>{title}</h3>
                        {subtitle && <p className="sheet-subtitle">{subtitle}</p>}
                    </div>
                    {action !== undefined ? (
                        action
                    ) : (
                        <Button variant="ghost" icon type="button" aria-label="Close" onClick={onClose}>
                            <X size={18} />
                        </Button>
                    )}
                </div>
                <div className="sheet-body">{children}</div>
                {footer && <div className="sheet-footer">{footer}</div>}
            </div>
        </div>
    );
}
