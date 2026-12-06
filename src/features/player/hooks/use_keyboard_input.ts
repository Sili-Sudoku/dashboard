import type { RefObject } from "react";
import { useEffect, useRef } from "react";

import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import type { InputMode, PuzzleSession } from "@/engine/runtime/session.ts";

import { createDigitEntry } from "./digit_entry.ts";
import { handleKeyDown } from "./handle_key.ts";
import { isInputTarget } from "./key_helpers.ts";

/** Keyboard interaction of the player.
 *  While Shift/Ctrl/Cmd is held alone (no other key yet), the number pad previews the mode that the key applies.
 *  On release, the held state restores `baseMode`, so the pad is not stuck in that mode.
 *  `scope` is the root element of the player: only key events that start inside it count. */
export const useKeyboardInput = (
    session: PuzzleSession,
    scope: RefObject<HTMLElement | null>,
    puzzle: CompiledPuzzle,
    actions: { check: () => void; undo: () => void; redo: () => void },
) => {
    const baseMode = useRef<InputMode>(session.inputMode);
    const modifierHeld = useRef(false);
    const { check, undo, redo } = actions;

    useEffect(() => {
        const entry = createDigitEntry(session, puzzle.domain);

        const restoreMode = () => {
            session.setInputMode(baseMode.current);
            modifierHeld.current = false;
        };

        /**
         * Events carry the real modifier state. If the preview is on but no modifier is down any more,
         * the key-up never reached us, so the mode must go back now. That key-up can be lost when focus
         * moved out of the player or into a text field while the key was held.
         */
        const healStaleModifier = (e: KeyboardEvent | PointerEvent) => {
            if (modifierHeld.current && !e.shiftKey && !e.ctrlKey && !e.metaKey) restoreMode();
        };

        const ctx = { session, entry, undo, redo, check, modifier: { held: modifierHeld, base: baseMode } };
        const onKeyDown = (e: KeyboardEvent) => {
            healStaleModifier(e);
            if (isInputTarget(e)) return;
            handleKeyDown(e, ctx);
        };

        const onKeyUp = (e: KeyboardEvent) => {
            if (!modifierHeld.current) return;
            if (e.key !== "Shift" && e.key !== "Control" && e.key !== "Meta") return;

            if (e.ctrlKey || e.metaKey) session.setInputMode("center");
            else if (e.shiftKey) session.setInputMode("corner");
            else restoreMode();
        };

        const onBlur = () => {
            entry.flush();
            if (modifierHeld.current) restoreMode();
        };

        const root = scope.current;
        root?.addEventListener("keydown", onKeyDown);
        // The key-up listens on the window, not on the player. The player does not see the release
        // when focus is elsewhere (another control, a text field, outside the player) at that moment.
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("pointerdown", healStaleModifier);
        window.addEventListener("blur", onBlur);
        return () => {
            entry.dispose();
            root?.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("pointerdown", healStaleModifier);
            window.removeEventListener("blur", onBlur);
        };
    }, [session, scope, puzzle.domain, check, undo, redo]);
};
