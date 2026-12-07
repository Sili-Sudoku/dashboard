/** Resolves the rules of a puzzle into the compiled rules and the constraints they switch. */

import { type CellId, type Geometry } from "@/engine/runtime/geometry.ts";
import { collectCells, type EvalContext } from "@/engine/runtime/expression.ts";
import { staticCheckExpr } from "@/engine/runtime/operators.ts";
import {
    type CompiledConstraint,
    objectIds,
    type CompiledRule,
    type PuzzleDefinition,
    type VisualObject,
} from "@/engine/runtime/puzzle.ts";

/**
 * Resolves the rules.
 * `enable` and `disable` go directly into the constraints they name.
 * "Enforce C only while W" is `implies(W, C)`. "Enforce C except while W" is `or(W, C)`.
 * So the evaluator and the solver do not need to know about rules.
 * This function changes `constraints` in place.
 */
export const compileRules = (
    def: PuzzleDefinition,
    geometry: Geometry,
    regions: Readonly<Record<string, readonly CellId[]>>,
    staticCtx: EvalContext,
    constraints: CompiledConstraint[],
    objects: readonly VisualObject[],
): CompiledRule[] | Error => {
    const out: CompiledRule[] = [];
    for (const [i, rule] of (def.rules ?? []).entries()) {
        const id = rule.id ?? `rule#${i + 1}`;
        const fail = (message: string) => new Error(`rule "${id}": ${message}`);
        let cells: readonly CellId[];
        try {
            staticCheckExpr(rule.when);
            cells = collectCells(rule.when, staticCtx);
        } catch (err) {
            return fail(err instanceof Error ? err.message : String(err));
        }

        const resolveCells = (effect: string, refs: readonly string[] | undefined): CellId[] | Error => {
            const found: CellId[] = [];
            for (const ref of refs ?? []) {
                const group = geometry.has(ref) ? [ref] : (regions[ref] ?? geometry.resolveRegion(ref));
                if (!group) return fail(`${effect}: "${ref}" is neither a cell nor a region`);
                found.push(...group);
            }
            return found;
        };
        const reveal = resolveCells("reveal", rule.then.reveal);
        if (reveal instanceof Error) return reveal;
        const appear = resolveCells("appear", rule.then.appear);
        if (appear instanceof Error) return appear;
        for (const [effect, refs] of [
            ["show", rule.then.show],
            ["hide", rule.then.hide],
        ] as const) {
            for (const ref of refs ?? []) {
                if (!objects.some((o) => objectIds(o).includes(ref)))
                    return fail(`${effect}: no visual object has the id "${ref}"`);
            }
        }
        for (const [effect, refs] of [
            ["enable", rule.then.enable],
            ["disable", rule.then.disable],
        ] as const) {
            for (const ref of refs ?? []) {
                const hits = constraints.filter((c) => c.id === ref || c.source === ref);
                if (hits.length === 0) return fail(`${effect}: no constraint has the id or name "${ref}"`);
                for (const c of hits) {
                    const index = constraints.indexOf(c);
                    constraints[index] = {
                        ...c,
                        expr: [effect === "enable" ? "implies" : "or", rule.when, c.expr],
                        // The footprint controls incremental re-evaluation. It must include what `when` reads.
                        cells: [...new Set([...c.cells, ...cells])],
                    };
                }
            }
        }

        out.push({
            id,
            when: rule.when,
            cells,
            reveal,
            appear,
            show: rule.then.show ?? [],
            hide: rule.then.hide ?? [],
        });
    }
    return out;
};
