/** Helpers of the operators that need no evaluation: three-valued logic, argument counts and ordering checks. */

import {
    ExpressionError,
    boolVal,
    unknownVal,
    type Expr,
    type Ternary,
    type Val,
} from "@/engine/runtime/expression.ts";

export const kleeneAnd = (values: Ternary[]): Ternary => {
    if (values.includes(false)) return false;
    if (values.includes("unknown")) return "unknown";
    return true;
};

export const kleeneOr = (values: Ternary[]): Ternary => {
    if (values.includes(true)) return true;
    if (values.includes("unknown")) return "unknown";
    return false;
};

export const ternaryVal = (t: Ternary): Val => (t === "unknown" ? unknownVal : boolVal(t));

export const expectArgs = (name: string, args: readonly Expr[], n: number): void => {
    if (args.length !== n) {
        throw new ExpressionError(`${name} expects ${n} argument(s), got ${args.length}`);
    }
};

export const orderCheck = (seq: readonly (number | null)[], ok: (a: number, b: number) => boolean): Ternary => {
    const results: Ternary[] = [];
    for (let i = 0; i + 1 < seq.length; i++) {
        const a = seq[i];
        const b = seq[i + 1];
        if (a === null || b === null) {
            results.push("unknown");
            continue;
        }
        results.push(ok(a, b));
    }
    return kleeneAnd(results);
};
