import { useSyncExternalStore } from "react";
import { Check, CircleAlert, X } from "lucide-react";

import { dismissToast, getToasts, pauseToast, resumeToast, subscribe } from "@/components/ui/toast/toast.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";

/** Mounted once in the app shell. Renders the toasts that `toast()` queues. */
export function ToastViewport() {
    const current = useSyncExternalStore(subscribe, getToasts);
    return (
        <div className="toast-viewport">
            {current.map((t) => (
                // role=alert interrupts a screen reader, so only errors get it.
                // The other toasts are polite status updates.
                // Pointer-over or keyboard focus holds the toast on screen.
                // When the pointer or focus leaves, the countdown continues from where it stopped.
                <div
                    key={t.id}
                    className={`toast toast-${t.kind}`}
                    role={t.kind === "error" ? "alert" : "status"}
                    onPointerEnter={() => pauseToast(t.id)}
                    onPointerLeave={() => resumeToast(t.id)}
                    onFocus={() => pauseToast(t.id)}
                    onBlur={() => resumeToast(t.id)}
                >
                    {/* The icon repeats what the colour says, so the kind does not depend on colour vision. */}
                    {t.kind === "error" && <CircleAlert size={16} className="toast-icon" aria-hidden="true" />}
                    {t.kind === "success" && <Check size={16} className="toast-icon" aria-hidden="true" />}
                    <span className="toast-message">{t.message}</span>
                    <Button
                        variant="ghost"
                        icon
                        size="sm"
                        type="button"

                        aria-label="Dismiss"
                        onClick={() => dismissToast(t.id)}
                    >
                        <X size={14} />
                    </Button>
                    {/* The countdown drains over the toast's lifetime.
                        CSS pauses it with the timer above while the toast has hover or focus. */}
                    <span className="toast-timer" style={{ animationDuration: `${t.duration}ms` }} aria-hidden="true" />
                </div>
            ))}
        </div>
    );
}
