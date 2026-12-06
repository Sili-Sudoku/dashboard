import type { Direction } from "@/engine/runtime/geometry.ts";

export const ARROW_KEYS: Record<string, Direction> = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
};

/**
 * Gets the digit from the physical key code, not from `e.key`.
 * On many layouts a held Shift changes `e.key` for the top-row digits (for example Shift+1 -> "!").
 */
export const digitFromCode = (code: string): number | null => {
    const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    return match ? Number(match[1]) : null;
};

export const isInputTarget = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    return !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
};

/** Focus is on a control. Its own Enter/Space behaviour must stay. */
export const isActivatable = () => {
    const active = document.activeElement;
    return active instanceof HTMLElement && !!active.closest("button, a[href], summary, select, [role=button]");
};

/**
 * The board is a Tab stop.
 * While it has focus, Tab/Shift+Tab move to the next/previous empty cell, but never wrap.
 * At the last (first) empty cell, Tab goes on to the normal focus order.
 * So keyboard users can always leave the board (no keyboard trap).
 */
export const isBoardFocused = () => {
    const active = document.activeElement;
    return active instanceof SVGElement && active.classList.contains("board");
};
