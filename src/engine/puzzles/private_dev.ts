/**
 * Development only. The gitignored files in `private/` open at `/p/private-<file name>`, for example
 * `/p/private-sudokucon_banner`. A link that holds the whole puzzle can be longer than the dev server accepts.
 * `main.tsx` loads this file only when `import.meta.env.DEV` is true, so a production build never holds these puzzles.
 */
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { addDevPuzzle } from "@/engine/puzzles/index.ts";

const files = import.meta.glob<PuzzleDefinition>("./private/*.json", { eager: true, import: "default" });

for (const [path, definition] of Object.entries(files)) {
    addDevPuzzle(`private-${path.slice("./private/".length, -".json".length)}`, definition);
}
