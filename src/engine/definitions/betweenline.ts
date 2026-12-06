/**
 * Between line: the two circled endpoints bound the value of every cell strictly between them.
 * The order does not matter: either endpoint can be the higher one.
 * The definition draws a path with circles at the endpoints.
 */

import { requireCellList, type ConstraintDefinition, type DefinitionOutput } from "@/engine/definitions/types.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import type { VisualObject } from "@/engine/runtime/puzzle.ts";

export const betweenline: ConstraintDefinition = (params, ctx): DefinitionOutput | Error => {
    const cells = requireCellList(params, "cells", ctx);
    if (cells instanceof Error) return new Error(`betweenline: ${cells.message}`);
    if (cells.length < 3) return new Error("betweenline: needs 2 endpoints and 1 or more inner cells");

    const end0 = cells[0];
    const end1 = cells[cells.length - 1];
    const middle = cells.slice(1, -1);

    const bounded = (lo: string, hi: string): Expr => [
        "and",
        ["<", ["value", lo], ["value", hi]],
        ...middle.map((m): Expr => ["and", ["<", ["value", lo], ["value", m]], ["<", ["value", m], ["value", hi]]]),
    ];

    const objects: VisualObject[] = [
        { kind: "path", cells, style: { stroke: "var(--betweenline)", strokeWidth: 0.2, opacity: 0.5, z: 1 } },
        {
            kind: "circle",
            at: end0,
            r: 0.4,
            style: { stroke: "var(--betweenline)", fill: "none", strokeWidth: 0.04, z: 2 },
        },
        {
            kind: "circle",
            at: end1,
            r: 0.4,
            style: { stroke: "var(--betweenline)", fill: "none", strokeWidth: 0.04, z: 2 },
        },
    ];

    return {
        constraints: [
            { expr: ["or", bounded(end0, end1), bounded(end1, end0)], label: `betweenline ${end0}..${end1}` },
        ],
        objects,
    };
};

betweenline.schema = {
    label: "Between line",
    fields: [{ kind: "cells", key: "cells", label: "Path (endpoints first and last)", min: 3 }],
};

betweenline.rule = "The digits on a between line must be between the two digits in the circles at its ends.";
