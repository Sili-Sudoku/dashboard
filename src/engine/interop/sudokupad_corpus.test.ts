import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { definitions } from "@/engine/definitions/index.ts";
import { importSudokuPad } from "@/engine/interop/sudokupad.ts";
import { compilePuzzle, solutionViolations } from "@/engine/runtime/compile.ts";
import { solve } from "@/engine/runtime/solver.ts";

/**
 * Real SudokuPad puzzles that the developer saved by hand in `src/engine/puzzles/private/adventure_raw/` (gitignored: they
 * belong to their setters, so none is in the repo). Without that folder every test here is skipped.
 *
 * A puzzle may be refused or have warnings. That is allowed here and is reported by name. The one thing that must
 * never happen is an import that is accepted but whose own stored solution breaks the imported rules: that board
 * would be a different puzzle from the original.
 */
const DIR = "src/engine/puzzles/private/adventure_raw";
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".scl")) : [];

describe.skipIf(files.length === 0)("SudokuPad corpus (private, local only)", () => {
    for (const file of files) {
        it(`${file}: an accepted import agrees with its stored solution`, () => {
            const imported = importSudokuPad(readFileSync(`${DIR}/${file}`, "utf8"), { sourceId: `adventure/${file}` });
            if (imported instanceof Error) return; // refused: nothing to compare
            const compiled = compilePuzzle(imported.puzzle, definitions);
            expect(compiled instanceof Error ? compiled.message : "compiled").toBe("compiled");
            if (compiled instanceof Error) return;
            expect([...solutionViolations(compiled)]).toEqual([]);
        });
    }

    // A rule that the importer dropped cannot contradict the solution, so the check above misses it. It does show here:
    // with a rule missing, the puzzle usually has more than one solution.
    // With the whole corpus (over a thousand puzzles) this takes about an hour: run it with CORPUS_REPORT=1.
    it.skipIf(!process.env.CORPUS_REPORT)(
        "report",
        async () => {
            const rows: string[] = [];
            for (const file of files) {
                const imported = importSudokuPad(readFileSync(`${DIR}/${file}`, "utf8"));
                if (imported instanceof Error) {
                    rows.push(`refused  ${file}: ${imported.message}`);
                    continue;
                }
                const compiled = compilePuzzle(imported.puzzle, definitions);
                const found = compiled instanceof Error ? undefined : await solve(compiled, { maxMs: 15_000 });
                const stored = imported.puzzle.solution ?? {};
                const same =
                    found?.status === "unique" &&
                    Object.entries(stored).every(([cell, digit]) => found.solution?.[cell] === digit);
                rows.push(`imported ${file}: ${found?.status ?? "not compiled"}${same ? " = stored solution" : ""}`);
            }
            console.info(rows.join("\n"));
        },
        4_000_000,
    );
});
