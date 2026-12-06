/**
 * A rule that the importer built but the stored solution breaks is a rule that the puzzle's setter meant differently
 * ("cage sums count doubled cells", "no digits of a cage may add up to the number"). Keeping it would make the board
 * reject the right answer. So such a rule stops being a constraint and stays a drawing: the cage keeps its number,
 * the line keeps its shape, and the player checks the board against the stored solution.
 */

import { definitions } from "@/engine/definitions/index.ts";
import { compilePuzzle, solutionViolations } from "@/engine/runtime/compile.ts";
import { isDefinitionRef, isNamedRule, type PuzzleDefinition, type VisualObject } from "@/engine/runtime/puzzle.ts";

const nameOf = (spec: PuzzleDefinition["constraints"][number]): string =>
    isNamedRule(spec) ? (spec.name ?? "a rule") : isDefinitionRef(spec) ? spec.use : "a rule";

/** A drawing on a cell that the puzzle does not have (a circle in the margin) is dropped, so the rest still shows. */
const withoutStrayDrawings = (puzzle: PuzzleDefinition): { puzzle: PuzzleDefinition; warnings: string[] } => {
    let current = puzzle;
    let count = 0;
    for (;;) {
        const result = compilePuzzle(current, definitions, { validateSolution: false });
        const cell =
            result instanceof Error ? /references unknown cell "([^"]+)"/.exec(result.message)?.[1] : undefined;
        if (cell === undefined) break;
        const before = current.objects ?? [];
        const after = before.filter((o) => !("at" in o && o.at === cell));
        if (after.length === before.length) break;
        count += before.length - after.length;
        current = { ...current, objects: after };
    }
    return {
        puzzle: current,
        warnings: count > 0 ? [`${count} drawing(s) on cells outside the grid were left out`] : [],
    };
};

export const demoteBrokenRules = (input: PuzzleDefinition): { puzzle: PuzzleDefinition; warnings: string[] } => {
    const tidy = withoutStrayDrawings(input);
    const puzzle = tidy.puzzle;
    const whole = compilePuzzle(puzzle, definitions, { validateSolution: false });
    if (!(whole instanceof Error) && solutionViolations(whole).size === 0) return { puzzle, warnings: tidy.warnings };
    const kept: PuzzleDefinition["constraints"][number][] = [];
    const drawings: VisualObject[] = [];
    const dropped = new Map<string, number>();
    for (const spec of puzzle.constraints) {
        const one = compilePuzzle({ ...puzzle, constraints: [spec], objects: [] }, definitions, {
            validateSolution: false,
        });
        // A rule that does not compile (it names a cell that is not there) cannot be enforced either.
        if (!(one instanceof Error) && solutionViolations(one).size === 0) {
            kept.push(spec);
            continue;
        }
        dropped.set(nameOf(spec), (dropped.get(nameOf(spec)) ?? 0) + 1);
        if (!(one instanceof Error)) for (const object of one.objects) drawings.push({ ...object, id: undefined });
    }
    if (dropped.size === 0) return { puzzle, warnings: tidy.warnings };
    const what = [...dropped].map(([name, n]) => `${n} ${name}`).join(", ");
    return {
        puzzle: { ...puzzle, constraints: kept, objects: [...(puzzle.objects ?? []), ...drawings] },
        warnings: [
            ...tidy.warnings,
            `${what} could not be enforced (the stored solution breaks them, or they name cells that are not there), so they were drawn only`,
        ],
    };
};
