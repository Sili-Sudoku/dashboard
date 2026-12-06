import type { PuzzleSession } from "@/engine/runtime/session.ts";

/** Does a *different*, longer domain value start with the digits of `prefix`?
 *  That is: can one more keypress extend `prefix` into a different, valid value? */
const hasLongerMatch = (domain: readonly number[], prefix: string): boolean =>
    domain.some((v) => v !== Number(prefix) && String(v).startsWith(prefix));

/** Commit delay for multi-digit entry (#large-domain follow-up).
 * It is long enough for a deliberate second keystroke and short enough that the key does not feel stuck. */
const DIGIT_COMMIT_DELAY_MS = 500;

export interface DigitEntry {
    /** A digit key was pressed. */
    push: (digitChar: string) => void;
    /** The player does something else: finish the buffered digits now. */
    flush: () => void;
    /** Stop the timer and drop the buffer. */
    dispose: () => void;
}

/**
 * Multi-digit entry (#large-domain follow-up): domains past 1-9 (for example 1-25 of a 25x25 puzzle)
 * need more than one keypress per value.
 * In "digit" mode, each keystroke applies live.
 * The first keystroke uses input() (one undo step, instant feedback, no wait).
 * A further digit that extends it uses replaceValue() (same undo step, it only corrects the preview).
 * So entry of "20" never looks like nothing happened while the code waits for a second digit.
 * In the note modes, a toggle is a flip, not an overwrite, so there is no live preview.
 * Notes resolve once, as before.
 */
export const createDigitEntry = (session: PuzzleSession, domain: readonly number[]): DigitEntry => {
    let buffer = "";
    let timer: number | undefined;
    let applyingOwnChange = false;

    const resetBuffer = () => {
        buffer = "";
        window.clearTimeout(timer);
    };

    const applyOwnChange = (fn: () => void) => {
        applyingOwnChange = true;
        fn();
        applyingOwnChange = false;
    };

    const resolveNoteBuffer = () => {
        const raw = buffer;
        resetBuffer();
        if (raw === "") return;
        const n = Number(raw);
        if (domain.includes(n)) applyOwnChange(() => session.input(n));
    };

    const push = (digitChar: string) => {
        // Colour mode: the digit picks a palette colour.
        // So there is no multi-digit value to buffer, whatever the domain of the puzzle.
        if (session.inputMode === "color") {
            session.input(Number(digitChar));
            return;
        }
        // Domains with single digits only behave as before:
        // instant commit, no wait for a second keystroke.
        if (!domain.some((v) => v >= 10)) {
            session.input(Number(digitChar));
            return;
        }

        const isNoteMode = session.inputMode !== "digit";
        let continuing = buffer !== "";
        let next = buffer + digitChar;

        if (!domain.includes(Number(next)) && !hasLongerMatch(domain, next)) {
            // Dead end for the buffered digits.
            // In digit mode, they already show (applied live as typed), so there is nothing to flush.
            // Start over.
            // In note mode, nothing is toggled yet. Resolve the buffer now,
            // then start over with this digit.
            if (isNoteMode) resolveNoteBuffer();
            else resetBuffer();
            next = digitChar;
            continuing = false;
            if (!domain.includes(Number(next)) && !hasLongerMatch(domain, next)) return;
        }

        buffer = next;
        const resolved = !hasLongerMatch(domain, next);
        const isValid = domain.includes(Number(next));

        if (!isNoteMode && isValid) {
            const n = Number(next);
            applyOwnChange(() => (continuing ? session.replaceValue(n) : session.input(n)));
        }

        window.clearTimeout(timer);
        if (resolved) {
            if (isNoteMode && isValid) applyOwnChange(() => session.input(Number(next)));
            buffer = "";
        } else {
            timer = window.setTimeout(() => {
                if (isNoteMode) resolveNoteBuffer();
                else resetBuffer();
            }, DIGIT_COMMIT_DELAY_MS);
        }
    };

    // Finishes the buffered digits when the player does something else (moves the cursor, erases, switches mode).
    // It does not wait for the timer.
    // Digit mode already applied the digits live, so it only drops the buffer.
    // Note mode did not toggle anything yet, so it must resolve the buffer now.
    const flush = () => {
        if (session.inputMode === "digit") resetBuffer();
        else resolveNoteBuffer();
    };

    // Any board change that is not our own live-applied digit (a NumberPad click, undo/redo)
    // invalidates the pending buffer.
    // So a stale buffer does not extend into a later keystroke and overwrite that other change.
    const unsubscribe = session.subscribe(() => {
        if (applyingOwnChange) return;
        resetBuffer();
    });

    return {
        push,
        flush,
        dispose: () => {
            unsubscribe();
            window.clearTimeout(timer);
            buffer = "";
        },
    };
};
