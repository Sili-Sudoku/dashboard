import { describeError, isOffline } from "@/services/fetch.ts";
import { fetchSudokuPad } from "@/services/puzzles.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

export type Imported = { puzzle: PuzzleDefinition; warnings: readonly string[] };

const PASTE_INSTEAD =
    "Paste the puzzle data instead: a link that starts with sudokupad.app/scl, or the text that starts with scl";

/**
 * Import from pasted scl data (a `sudokupad.app/scl...` link, the `scl...` text, or its JSON). This needs no network.
 * A short id link (`sudokupad.app/<id>`) needs a fetch, and the browser cannot read that site (no CORS headers), so the
 * API fetches it (`GET /v1/sudokupad`). Without the API a short link fails with a message that says what to paste
 * instead, so import still works offline.
 */
export const importSudokuPadLocal = async (pasted: string): Promise<Imported | Error> => {
    const { extractSudokuPadId, importSudokuPad } = await import("@/engine/interop/sudokupad.ts");
    const id = extractSudokuPadId(pasted);
    if (!id) return importSudokuPad(pasted);
    try {
        const { data } = await fetchSudokuPad(id);
        return importSudokuPad(data, { sourceId: id });
    } catch (err) {
        return new Error(
            isOffline(err)
                ? `a short SudokuPad link needs the server, and it cannot be reached. ${PASTE_INSTEAD}`
                : `${describeError(err).replace(/\.?$/, ".")} ${PASTE_INSTEAD}`,
        );
    }
};
