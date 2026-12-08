import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Check, CircleAlert, X } from "lucide-react";

import { dismissToast, getToasts, pauseToast, resumeToast, subscribe } from "@/components/ui/toast/toast.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";

/** The screens where a toast is one line over the page and takes no taps. Keep it equal to the media query in style.css. */
const PHONE = "(max-width: 640px), (max-height: 520px)";
const GAP_PX = 8;
const HEADER = ".app-header";

/** The text of a toast. A message shows at most 3 lines, so a long one cannot fill the screen. An error is not cut,
 *  because the reason is in the text. The whole text stays in the page for a screen reader. When lines are cut off, a
 *  click or a tap on the text opens the whole text in a box that scrolls, and a second one closes it. The toast stays
 *  while it is open. On a phone only this text takes taps (style.css). */
function Message({ id, text, clamp }: { id: number; text: string; clamp: boolean }) {
    const ref = useRef<HTMLSpanElement>(null);
    const [cut, setCut] = useState(false);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!clamp || !el || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(() => {
            if (!el.classList.contains("open")) setCut(el.scrollHeight > el.clientHeight + 1);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [text, clamp]);

    const toggle = () => {
        // A drag to select the text is not a click to open it.
        if (window.getSelection()?.toString()) return;
        if (open) resumeToast(id);
        else pauseToast(id);
        setOpen(!open);
    };
    const expandable = clamp && (cut || open);

    return (
        <span
            className={`toast-body${expandable ? " expandable" : ""}`}
            {...(expandable && {
                role: "button",
                tabIndex: 0,
                "aria-expanded": open,
                onClick: toggle,
                onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    toggle();
                },
            })}
        >
            <span ref={ref} className={`toast-message${clamp ? " clamp" : ""}${open ? " open" : ""}`}>
                {text}
            </span>
        </span>
    );
}

/** Mounted once in the app shell. Renders the toasts that `toast()` queues. */
export function ToastViewport() {
    const current = useSyncExternalStore(subscribe, getToasts);
    const ref = useRef<HTMLDivElement>(null);
    const shown = current.length > 0;

    // On a phone, a toast sits near the top, just under the header. When the header has scrolled away, it sits at the top
    // edge of style.css.
    useEffect(() => {
        const viewport = ref.current;
        // jsdom (the unit tests) has no matchMedia.
        if (!viewport || !shown || !window.matchMedia?.(PHONE).matches) return;
        const place = () => {
            const bottom = document.querySelector(HEADER)?.getBoundingClientRect().bottom ?? 0;
            viewport.style.top = bottom > 0 ? `${bottom + GAP_PX}px` : "";
        };
        place();
        window.addEventListener("scroll", place, { passive: true });
        window.addEventListener("resize", place);
        return () => {
            window.removeEventListener("scroll", place);
            window.removeEventListener("resize", place);
            viewport.style.top = "";
        };
    }, [shown]);

    return (
        <div className="toast-viewport" ref={ref}>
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
                    <Message id={t.id} text={t.message} clamp={t.kind !== "error"} />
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
