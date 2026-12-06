import type { MutableRefObject } from "react";

import type { InputMode, PuzzleSession } from "@/engine/runtime/session.ts";

import type { DigitEntry } from "./digit_entry.ts";
import { ARROW_KEYS, digitFromCode, isActivatable, isBoardFocused } from "./key_helpers.ts";

/** What a key press needs from the player. */
export interface KeyContext {
    session: PuzzleSession;
    entry: DigitEntry;
    undo: () => void;
    redo: () => void;
    check: () => void;
    /** While Shift/Ctrl/Cmd is held alone, the number pad previews the mode that the key applies.
     *  `base` is the mode to go back to when the key is released. */
    modifier: { held: MutableRefObject<boolean>; base: MutableRefObject<InputMode> };
}

/** A key with Ctrl, Cmd or Shift and a digit toggles a note. It returns true when the key was a note key.
 *  Ctrl/Cmd+<digit> toggles a centre note. Shift+<digit> toggles a corner note.
 *  Both act directly, whatever the current note-mode toggle is.
 *  Note: some browsers reserve Ctrl+1-9 for tab switching. */
const noteShortcut = (e: KeyboardEvent, session: PuzzleSession): boolean => {
    if (!(e.ctrlKey || e.metaKey || e.shiftKey)) return false;
    const digit = digitFromCode(e.code);
    if (digit === null) return false;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) session.toggleCenterNote(digit);
    else session.toggleCornerNote(digit);
    return true;
};

/** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y. It returns true when the key was an undo or redo key. */
const historyShortcut = (e: KeyboardEvent, { undo, redo }: KeyContext): boolean => {
    if (!(e.ctrlKey || e.metaKey)) return false;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return false;
    e.preventDefault();
    if (key === "y" || e.shiftKey) redo();
    else undo();
    return true;
};

/** The key-down handler of the player, after the check for a stale modifier. */
export const handleKeyDown = (e: KeyboardEvent, ctx: KeyContext): void => {
    const { session, entry, modifier } = ctx;
    const isPlainDigit = /^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.shiftKey;
    // Any other action commits the buffered digits of a part-typed multi-digit value,
    // so they do not land later.
    if (!isPlainDigit) entry.flush();

    if (e.key in ARROW_KEYS) {
        e.preventDefault();
        session.moveCursor(ARROW_KEYS[e.key], e.shiftKey);
        return;
    }
    if (noteShortcut(e, session)) return;
    // Bare modifier press (no digit yet): preview that mode on the pad.
    // Shift alone previews corner. Ctrl/Cmd previews centre.
    // The preview lasts while the key is down.
    if (e.key === "Shift" || e.key === "Control" || e.key === "Meta") {
        if (!modifier.held.current) {
            modifier.base.current = session.inputMode;
            modifier.held.current = true;
        }
        session.setInputMode(e.key === "Shift" ? "corner" : "center");
        return;
    }
    // "0" is a plain digit here, as any other digit.
    // It means "erase" only in domains that do not include it.
    // input() and push() already do nothing for a digit outside the domain,
    // so 0 needs no special code.
    if (isPlainDigit) {
        entry.push(e.key);
        return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        session.erase();
        return;
    }
    if (e.key === " ") {
        if (isActivatable()) return;
        e.preventDefault();
        session.setInputMode(session.inputMode === "digit" ? "corner" : "digit");
        return;
    }
    if (e.key === "Tab" && isBoardFocused()) {
        if (session.jumpToEmptyCell(e.shiftKey ? -1 : 1, false)) e.preventDefault();
        return;
    }
    if (e.key === "Enter") {
        if (isActivatable()) return;
        e.preventDefault();
        session.selectSameValue();
        return;
    }
    if (historyShortcut(e, ctx)) return;
    // SudokuPad 'V' check.
    // PuzzleSession does nothing if the puzzle has no declared solution, so no gate is needed here.
    if (!e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        ctx.check();
        return;
    }
    if (e.key === "Escape") session.selectNone();
};
