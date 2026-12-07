/**
 * Compile a `PuzzleDefinition` into a `CompiledPuzzle`.
 *
 * Tasks:
 *   - build the geometry
 *   - validate givens, regions and objects against it
 *   - expand definition references (`{ use: "thermometer", ... }`) to primitives
 *     with the injected registry
 *   - check every primitive expression statically
 *   - resolve the cell footprint of each constraint
 *
 * It returns an `Error` and never throws. So callers can show problems in the UI.
 */

import { type CellId } from "@/engine/runtime/geometry.ts";
import { evaluate, lookupFromRecord } from "@/engine/runtime/evaluate.ts";
import { collectCells, ExpressionError, type EvalContext } from "@/engine/runtime/expression.ts";
import { staticCheckExpr } from "@/engine/runtime/operators.ts";
import {
    type CompiledConstraint,
    type CompiledPuzzle,
    type PuzzleDefinition,
    type VisualObject,
} from "@/engine/runtime/puzzle.ts";
import type { CompileContext, DefinitionRegistry } from "@/engine/definitions/types.ts";
import { checkDefinition } from "@/engine/runtime/compile_check.ts";
import { compileRules } from "@/engine/runtime/compile_rules.ts";
import { expandSpec } from "@/engine/runtime/compile_expand.ts";
import { restyle, validateObjects } from "@/engine/runtime/compile_objects.ts";

export { isSafeImageUrl, isSafeColor } from "@/engine/runtime/compile_objects.ts";

export const compilePuzzle = (
    def: PuzzleDefinition,
    registry: DefinitionRegistry = {},
    options?: { validateSolution?: boolean },
): CompiledPuzzle | Error => {
    const checked = checkDefinition(def);
    if (checked instanceof Error) return checked;
    const { geometry, domain, regions, givens } = checked;

    const compileCtx: CompileContext = { geometry, regions, domain };
    const staticCtx: EvalContext = {
        geometry,
        regions,
        domain,
        valueOf: () => null,
    };

    const constraints: CompiledConstraint[] = [];
    const objects: VisualObject[] = [...(def.objects ?? [])];
    const counters: Record<string, number> = {};

    for (const spec of def.constraints) {
        const expanded = expandSpec(spec, registry, compileCtx);
        if (expanded instanceof Error) return expanded;

        // Collected so the objects of this spec (below) get the ids of their constraints.
        // A caller can tolerate a solution/constraint mismatch (see validateSolution below).
        // Then the caller can still show which shape on the board is the violator.
        const specConstraintIds: string[] = [];
        for (const emitted of expanded.constraints) {
            try {
                staticCheckExpr(emitted.expr);
            } catch (err) {
                return err instanceof ExpressionError
                    ? new Error(`constraint from "${expanded.source}": ${err.message}`)
                    : err instanceof Error
                      ? err
                      : new Error(String(err));
            }

            let cells: readonly CellId[];
            try {
                cells = collectCells(emitted.expr, staticCtx);
            } catch (err) {
                return err instanceof Error
                    ? new Error(`constraint from "${expanded.source}": ${err.message}`)
                    : new Error(String(err));
            }

            const n = (counters[expanded.source] = (counters[expanded.source] ?? 0) + 1);
            const id = `${expanded.source}#${n}`;
            specConstraintIds.push(id);
            constraints.push({
                id,
                expr: emitted.expr,
                cells,
                source: expanded.source,
                label: emitted.label,
            });
        }

        if (expanded.objects) {
            const objectsError = validateObjects(expanded.objects, geometry);
            if (objectsError) return objectsError;
            const restyled = restyle(expanded.objects, spec);
            if (restyled instanceof Error) return restyled;
            objects.push(...restyled.map((o) => (o.id ? o : { ...o, id: specConstraintIds.join(",") })));
        }
    }

    const rules = compileRules(def, geometry, regions, staticCtx, constraints, objects);
    if (rules instanceof Error) return rules;

    const compiled: CompiledPuzzle = {
        metadata: def.metadata,
        geometry: def.geometry,
        domain,
        regions,
        givens,
        fog: def.fog,
        rules,
        objects,
        constraints,
        solution: def.solution,
        presentation: def.presentation ?? {},
    };

    if (def.solution && options?.validateSolution !== false) {
        const ids = [...solutionViolations(compiled)];
        if (ids.length > 0) {
            return new Error(`declared solution violates constraint(s): ${ids.join(", ")}`);
        }
    }

    return compiled;
};

/** The ids of the compiled constraints that the declared solution of the puzzle fails, if any.
 *  This is the same check that `compilePuzzle` normally rejects on (see `validateSolution` above).
 *  It is a separate export for a tolerant caller (for example the visual builder on the Author page,
 *  during placement). The caller can then get a puzzle to render and highlight only the failing
 *  constraints. The whole preview does not fail because of one bad placement.
 *  The result is empty if the puzzle has no declared solution. */
export const solutionViolations = (compiled: CompiledPuzzle): ReadonlySet<string> => {
    if (!compiled.solution) return new Set();
    const result = evaluate(compiled, lookupFromRecord(compiled.solution));
    return new Set(result.constraints.filter((c) => c.status === "violated").map((c) => c.id));
};
