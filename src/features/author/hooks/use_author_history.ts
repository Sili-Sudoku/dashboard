import { useEffect, useState } from "react";

/** Maximum number of snapshots for author undo. Each snapshot is a full JSON text, so the number has a limit. */
const HISTORY_LIMIT = 100;

/** One entry of the author undo history: the puzzle JSON and the pinned tools of the visual builder. */
interface Snapshot {
    text: string;
    tools: readonly string[];
}

interface Target {
    text: string;
    tools: readonly string[];
    setText: (text: string) => void;
    setSubmitted: (text: string) => void;
    setTools: (tools: readonly string[]) => void;
}

/** Undo/redo for changes made *to the puzzle*.
 *  These are visual-builder placements, grid-size edits, imports, and loading an example.
 *  The Undo/Redo of the board (and Ctrl+Z) shows them, through externalHistory of PuzzlePlayer.
 *  That history tries the digits entered on the board first.
 *  Typing in the JSON box keeps the native undo of the textarea.
 *  The snapshots here cover what that undo cannot see, because they replace the text from code.
 *
 *  A snapshot is the puzzle text *and* the toolbox of the visual builder (its pinned tools).
 *  So undo also puts back a tool that you just pinned or removed. */
export function useAuthorHistory({ text, tools, setText, setSubmitted, setTools }: Target) {
    const [history, setHistory] = useState<{ past: readonly Snapshot[]; future: readonly Snapshot[] }>({
        past: [],
        future: [],
    });
    const restore = (snapshot: Snapshot) => {
        setText(snapshot.text);
        setSubmitted(snapshot.text);
        setTools(snapshot.tools);
    };
    /** One undoable step: change the puzzle text, the toolbox, or both. */
    const applyChange = (change: { text?: string; tools?: readonly string[] }) => {
        const next = { text: change.text ?? text, tools: change.tools ?? tools };
        if (next.text !== text || next.tools.join() !== tools.join()) {
            setHistory((h) => ({ past: [...h.past, { text, tools }].slice(-HISTORY_LIMIT), future: [] }));
        }
        setText(next.text);
        setSubmitted(next.text);
        setTools(next.tools);
    };
    const applyText = (json: string) => applyChange({ text: json });
    const undo = () => {
        const prev = history.past[history.past.length - 1];
        if (prev === undefined) return;
        setHistory({ past: history.past.slice(0, -1), future: [{ text, tools }, ...history.future] });
        restore(prev);
    };
    const redo = () => {
        const [next, ...rest] = history.future;
        if (next === undefined) return;
        setHistory({ past: [...history.past, { text, tools }], future: rest });
        restore(next);
    };
    return {
        canUndo: history.past.length > 0,
        canRedo: history.future.length > 0,
        applyChange,
        applyText,
        undo,
        redo,
    };
}

/** While the puzzle does not compile, there is no board.
 *  So the player gives no Undo button and no Ctrl+Z handler.
 *  But an edit that broke the puzzle (for example, a grid size it cannot satisfy) is when you need to step back.
 *  So in that state the page handles Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y itself.
 *  Text fields keep their native undo. */
export function useBoardlessUndo(hasBoard: boolean, undo: () => void, redo: () => void) {
    useEffect(() => {
        if (hasBoard) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            const target = e.target as HTMLElement | null;
            if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
            const key = e.key.toLowerCase();
            if (key === "z") {
                e.preventDefault();
                if (e.shiftKey) redo();
                else undo();
            } else if (key === "y") {
                e.preventDefault();
                redo();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });
}
