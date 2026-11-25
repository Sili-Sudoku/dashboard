import type { PuzzleDefinition } from "@/runtime/puzzle.ts";

export type Imported = { puzzle: PuzzleDefinition; warnings: readonly string[] };

/**
 * Import from pasted scl data (a `sudokupad.app/scl...` link, the `scl...` text, or its JSON). This works in a build.
 * A short id link (`sudokupad.app/<id>`) needs a fetch, and the browser cannot read that site (no CORS headers).
 * In development the Vite dev server fetches it at `/__dev/sudokupad/<id>` (`sudokuPadDevProxy` in `vite.config.ts`).
 * A build has no route to the site, so a short id is refused there with a message that says what to paste instead.
 * This file is the one exception in the local-first test (`ALLOWED` in `src/app/local_first.test.tsx`).
 */
export const importSudokuPadLocal = async (pasted: string): Promise<Imported | Error> => {
    const { extractSudokuPadId, importSudokuPad } = await import("@/interop/sudokupad.ts");
    const id = extractSudokuPadId(pasted);
    if (!id) return importSudokuPad(pasted);
    if (!import.meta.env.DEV) {
        return new Error(
            "a short SudokuPad link cannot be read from here. Paste the puzzle data instead: a link that starts with sudokupad.app/scl, or the text that starts with scl",
        );
    }
    try {
        const response = await fetch(`/__dev/sudokupad/${id}`);
        const text = await response.text();
        return response.ok ? importSudokuPad(text, { sourceId: id }) : new Error(text);
    } catch (err) {
        return new Error(`cannot fetch the puzzle: ${err instanceof Error ? err.message : String(err)}`);
    }
};
