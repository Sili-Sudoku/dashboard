/**
 * Puzzles imported from SudokuPad. They are someone else's work, so they are private to this browser:
 * they live in localStorage only, they have no link that carries them (the player opens `/i/<id>` and reads them
 * from here), and nothing in the app sends them to a server. Another person, or another browser, cannot open one.
 * Publishing is not offered for them (it is only on the Author page, and an import never goes there).
 */
import { definitions } from "@/engine/definitions/index.ts";
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { IMPORTED_FORMAT, decodeSaved, encodeSaved } from "@/engine/runtime/saved.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { parsePuzzle } from "@/engine/runtime/serialization.ts";

const PREFIX = "cpr:imported:";

/** The id of an imported puzzle, from its content: importing the same puzzle twice gives one entry.
 *  It starts with "sp-" and is 13 characters, so it can never look like a server id (see `looksPublished`). */
const idOf = (def: PuzzleDefinition): string => {
    const text = JSON.stringify(def);
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        a = Math.imul(a ^ c, 2654435761);
        b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return `sp-${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0").slice(0, 2)}`;
};

/** Is this a local import id? The player checks it before it looks anywhere else. */
export const isImportedId = (id: string): boolean => /^sp-[0-9a-f]{10}$/.test(id);

const read = (id: string): PuzzleDefinition | undefined => {
    if (!isImportedId(id)) return undefined;
    try {
        const raw = localStorage.getItem(PREFIX + id);
        const parsed = raw ? parsePuzzle(decodeSaved(raw, IMPORTED_FORMAT)) : undefined;
        return parsed instanceof Error ? undefined : parsed;
    } catch {
        return undefined;
    }
};

export const getImported = read;

/** Keep an import on this device. It gives its id, or an Error if the browser has no room left. An import is kept even
 *  when it is not exact. If its stored solution breaks the rules that were read, a rule was misread: the solution is
 *  dropped (the rules alone decide a finished grid) and `note` says so. */
export const saveImported = (input: PuzzleDefinition): { id: string; note?: string } | Error => {
    let def = input;
    let note: string | undefined;
    const compiled = compilePuzzle(def, definitions);
    if (compiled instanceof Error) {
        def = { ...def, solution: undefined };
        const again = compilePuzzle(def, definitions);
        if (again instanceof Error) return again;
        note = "the stored solution does not fit the rules that were read, so it was left out";
    }
    const id = idOf(def);
    const stored: PuzzleDefinition = { ...def, metadata: { ...def.metadata, id } };
    try {
        localStorage.setItem(PREFIX + id, encodeSaved(stored, IMPORTED_FORMAT));
        return note ? { id, note } : { id };
    } catch {
        return new Error("this browser has no storage left for the puzzle");
    }
};

/** Forget an import and the progress, pen marks and times that go with it. */
export const removeImported = (id: string): void => {
    if (!isImportedId(id)) return;
    for (const prefix of [PREFIX, "cpr:progress:", "cpr:pen:", "cpr:stats:"]) localStorage.removeItem(prefix + id);
};

export const listImported = (): PuzzleDefinition[] => {
    const out: PuzzleDefinition[] = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            const def = key?.startsWith(PREFIX) ? read(key.slice(PREFIX.length)) : undefined;
            if (def) out.push(def);
        }
    } catch {
        // Storage is not readable: the list is empty.
    }
    return out.sort((x, y) => x.metadata.title.localeCompare(y.metadata.title));
};
