/**
 * The check behind the `validate-puzzle` command. The API runs the command as a separate process.
 * One engine decides what a valid puzzle is, so the server has no solver of its own.
 */
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { parsePuzzle } from "@/engine/runtime/serialization.ts";
import { solve } from "@/engine/runtime/solver.ts";
import { definitions } from "@/engine/definitions/index.ts";

export interface Verdict {
    valid: boolean;
    /** "unknown" means the puzzle was not decided: it is malformed, or the solver ran out of time. */
    solutions: "none" | "one" | "many" | "unknown";
    errors: string[];
}

export const MAX_INPUT_BYTES = 256 * 1024;
export const MAX_CELLS = 5_000;
export const SOLVER_TIMEOUT_MS = 10_000;

const bad = (message: string, solutions: Verdict["solutions"] = "unknown"): Verdict => ({
    valid: false,
    solutions,
    errors: [message],
});

export const validatePuzzle = async (
    input: string,
    options: { maxMs?: number; maxBytes?: number } = {},
): Promise<Verdict> => {
    if (Buffer.byteLength(input) > (options.maxBytes ?? MAX_INPUT_BYTES)) return bad("the puzzle is too large");
    const parsed = parsePuzzle(input);
    if (parsed instanceof Error) return bad(parsed.message);
    const compiled = compilePuzzle(parsed, definitions);
    if (compiled instanceof Error) return bad(compiled.message);
    const cells = new Set(Object.values(compiled.regions).flat()).size;
    if (cells > MAX_CELLS) return bad(`the puzzle has more than ${MAX_CELLS} cells`);

    const result = await solve(compiled, { maxMs: options.maxMs ?? SOLVER_TIMEOUT_MS });
    switch (result.status) {
        case "unique":
            return { valid: true, solutions: "one", errors: [] };
        case "multiple":
            return { valid: true, solutions: "many", errors: [] };
        case "none":
            return bad("the puzzle has no solution", "none");
        default:
            return bad("the solver could not decide within the time limit");
    }
};
