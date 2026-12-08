import type { ReactNode } from "react";
import { createPortal } from "react-dom";

import { useFocusTrap } from "@/hooks/use_focus_trap.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";

interface Props {
    title: string;
    children: ReactNode;
    confirmLabel: string;
    /** The label of the way out (default "Cancel"). */
    cancelLabel?: string;
    onCancel: () => void;
    onConfirm: () => void;
}

/**
 * A question that needs a yes before an action that cannot be taken back (leaving the site, for example).
 * The way out comes first, so it has the focus when the dialog opens: Enter does not confirm by accident.
 * Escape and a click outside cancel.
 */
export default function ConfirmDialog({
    title,
    children,
    confirmLabel,
    cancelLabel = "Cancel",
    onCancel,
    onConfirm,
}: Props) {
    const { ref, onKeyDown } = useFocusTrap<HTMLDivElement>();
    // In the body, above every sheet, so it is never behind a popup that opened before it.
    return createPortal(
        <div className="confirm-backdrop" onClick={onCancel}>
            <div
                className="confirm-dialog"
                role="dialog"
                aria-modal="true"
                aria-label={title}
                ref={ref}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    if (e.key === "Escape") onCancel();
                    onKeyDown(e);
                }}
            >
                <h3>{title}</h3>
                <div className="confirm-body">{children}</div>
                <div className="confirm-actions">
                    <Button type="button" onClick={onCancel}>
                        {cancelLabel}
                    </Button>
                    <Button variant="primary" type="button" onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
