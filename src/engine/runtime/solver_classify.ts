/** The sort of each constraint: a plain allDifferent that the solver checks directly, or any other. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { isCall, type Expr } from "@/engine/runtime/expression.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

/**
 * True only if `expr` is exactly `[allDifferent|distinct, [cells|region|values, selector]]`.
 * The `selector` must be a bare string (a region selector such as "row:0") or a literal
 * array of cell-id strings. This means "these raw cell values are all different".
 * No value is transformed or composed.
 * The test is conservative. Any other shape goes to the generic oracle and is never classified as simple.
 * Examples are an expression nested inside `not` or `and`, and one built from `["list", ...]`,
 * arithmetic, or other operators.
 */
export const isSimpleAllDifferent = (expr: Expr): boolean => {
    if (!isCall(expr) || expr.length !== 2) return false;
    const [head, arg] = expr;
    if (head !== "allDifferent" && head !== "distinct") return false;
    if (!isCall(arg) || arg.length !== 2) return false;
    const [argHead, sel] = arg;
    if (argHead !== "cells" && argHead !== "region" && argHead !== "values") return false;
    if (typeof sel === "string") return true;
    return Array.isArray(sel) && sel.every((s) => typeof s === "string");
};

export interface Classification {
    /** For each cell, the full cell groups (including the cell) of each simple allDifferent that touches it. */
    groupsByCell: ReadonlyMap<CellId, readonly (readonly CellId[])[]>;
    /** Cells that at least one non-simple constraint touches. These still need the generic oracle. */
    hasComplex: ReadonlySet<CellId>;
    /** Each other cell that shares a constraint (simple or complex) with a cell. Forward checking uses these. */
    neighbors: ReadonlyMap<CellId, readonly CellId[]>;
    /** The plain allDifferent groups with as many cells as there are values: each value has to appear in each one. */
    fullGroups: readonly (readonly CellId[])[];
}

export const classify = (puzzle: CompiledPuzzle): Classification => {
    const groupsByCell = new Map<CellId, (readonly CellId[])[]>();
    const fullGroups: (readonly CellId[])[] = [];
    const hasComplex = new Set<CellId>();
    const neighborSets = new Map<CellId, Set<CellId>>();
    for (const c of puzzle.constraints) {
        const simple = isSimpleAllDifferent(c.expr);
        if (simple && c.cells.length === puzzle.domain.length && new Set(c.cells).size === c.cells.length)
            fullGroups.push(c.cells);
        for (const cell of c.cells) {
            if (simple) {
                const groups = groupsByCell.get(cell);
                if (groups) groups.push(c.cells);
                else groupsByCell.set(cell, [c.cells]);
            } else {
                hasComplex.add(cell);
            }
            let set = neighborSets.get(cell);
            if (!set) {
                set = new Set();
                neighborSets.set(cell, set);
            }
            for (const other of c.cells) if (other !== cell) set.add(other);
        }
    }
    const neighbors = new Map<CellId, readonly CellId[]>();
    for (const [cell, set] of neighborSets) neighbors.set(cell, [...set]);
    return { groupsByCell, hasComplex, neighbors, fullGroups };
};

/** O(group size) direct check. Does any OTHER filled cell in a simple group of `cell` already hold `value`? */
export const cheapConflict = (
    cell: CellId,
    value: number,
    board: ReadonlyMap<CellId, number>,
    groupsByCell: Classification["groupsByCell"],
): boolean => {
    for (const group of groupsByCell.get(cell) ?? []) {
        for (const other of group) {
            if (other !== cell && board.get(other) === value) return true;
        }
    }
    return false;
};
