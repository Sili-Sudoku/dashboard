/** Expands one constraint spec into primitive constraints, with the registry of definitions. */

import { type Expr } from "@/engine/runtime/expression.ts";
import { isDefinitionRef, isNamedRule, type ConstraintSpec, type VisualObject } from "@/engine/runtime/puzzle.ts";
import type { CompileContext, DefinitionRegistry } from "@/engine/definitions/types.ts";

export interface ExpandedSpec {
    source: string;
    constraints: readonly { expr: Expr; label?: string }[];
    objects?: readonly VisualObject[];
}

export const expandSpec = (
    spec: ConstraintSpec,
    registry: DefinitionRegistry,
    ctx: CompileContext,
): ExpandedSpec | Error => {
    if (isNamedRule(spec)) {
        // A comma separates object ids, so a name cannot contain one.
        const name = (spec.name ?? "").trim().replace(/,/g, " ");
        return { source: name || "primitive", constraints: [{ expr: spec.rule }] };
    }
    if (!isDefinitionRef(spec)) {
        return { source: "primitive", constraints: [{ expr: spec }] };
    }

    const definition = registry[spec.use];
    if (!definition) {
        return new Error(`unknown definition "${spec.use}" (available: ${Object.keys(registry).join(", ") || "none"})`);
    }

    const { use, ...params } = spec;
    const out = definition(params, ctx);
    if (out instanceof Error) return out;
    return { source: use, constraints: out.constraints, objects: out.objects };
};
