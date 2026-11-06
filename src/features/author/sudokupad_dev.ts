import type { PuzzleDefinition } from "@/runtime/puzzle.ts";

export type Imported = { puzzle: PuzzleDefinition; warnings: readonly string[] };

/**
 * Development only: import from a sudokupad.app link or id, or from pasted scl data.
 *
 * The browser cannot read sudokupad.app (no CORS headers), so the Vite dev server fetches it for us at
 * `/__dev/sudokupad/<id>` (`sudokuPadDevProxy` in `vite.config.ts`). In a build, `import.meta.env.DEV` is false,
 * so the first line returns and the rest is dead code. The converter is not bundled and the build has no route
 * to the site. This file is the one exception in the local-first test (`ALLOWED` in `src/app/local_first.test.tsx`).
 * A hosted version needs its own endpoint behind an admin login, and this function is where it would change.
 */
export const importSudokuPadDev = async (pasted: string): Promise<Imported | Error> => {
    if (!import.meta.env.DEV) return new Error("importing from SudokuPad is only available in development");
    const { extractSudokuPadId, importSudokuPad } = await import("@/interop/sudokupad.ts");
    const id = extractSudokuPadId(pasted);
    if (!id) return importSudokuPad(pasted);
    try {
        const response = await fetch(`/__dev/sudokupad/${id}`);
        const text = await response.text();
        return response.ok ? importSudokuPad(text, { sourceId: id }) : new Error(text);
    } catch (err) {
        return new Error(`cannot fetch the puzzle: ${err instanceof Error ? err.message : String(err)}`);
    }
};
