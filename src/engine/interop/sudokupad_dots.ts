/**
 * Dots on the corners where cells meet, each with a number or a letter. What a dot means is named by the rules text,
 * and the stored solution decides whether the dot fits: "sum dots" (the number is the sum of the cells it touches),
 * "quadruples" (the digits of the number are all among the cells it touches) and "ciphered sum dots" (a letter
 * stands for a sum that the solver finds: dots with one letter have one sum, dots with two letters have two).
 */

import type { ConstraintSpec } from "@/engine/runtime/puzzle.ts";
import type { RuleOut } from "@/engine/interop/sudokupad_linerules.ts";

export type CornerDot = {
    /** The number or letter written in the dot. */
    text: string;
    /** The cells that the dot touches. */
    cells: readonly string[];
};

export type DotOptions = {
    solution: Readonly<Record<string, number>>;
    rulesText: string;
};

const SUM_DOT = /sum dots?/i;
const QUAD = /quadruple/i;
const CIPHER = /cipher/i;

const sumOf = (d: CornerDot, o: DotOptions) => d.cells.reduce((s, c) => s + (o.solution[c] ?? NaN), 0);
const sumExpr = (cells: readonly string[]) => ["sum", ["cells", [...cells]]] as RuleOut["expr"];

/** The rules for a set of corner dots, and a note for what was read or left out. */
export const dotRules = (
    dots: readonly CornerDot[],
    o: DotOptions,
): { rules: RuleOut[]; specs: ConstraintSpec[]; warnings: string[] } => {
    const none = { rules: [], specs: [], warnings: [] };
    const usable = dots.filter((d) => d.cells.length >= 2);
    if (usable.length === 0) return none;
    const rules: RuleOut[] = [];
    const specs: ConstraintSpec[] = [];
    const warnings: string[] = [];
    const letters = usable.filter((d) => /^[A-Za-z]$/.test(d.text));
    const numbers = usable.filter((d) => /^\d+$/.test(d.text));

    if (letters.length > 0 && CIPHER.test(o.rulesText)) {
        const sums = new Map<string, number>();
        let fits = true;
        for (const d of letters) {
            const s = sumOf(d, o);
            if (Number.isNaN(s) || (sums.has(d.text) && sums.get(d.text) !== s)) fits = false;
            sums.set(d.text, s);
        }
        if (new Set(sums.values()).size !== sums.size) fits = false;
        if (fits) {
            warnings.push(
                `${letters.length} dot(s) with letters were read as ciphered sum dots because the stored solution fits it`,
            );
            const first = new Map<string, CornerDot>();
            for (const d of letters) {
                const base = first.get(d.text);
                if (base) rules.push({ name: "Ciphered sum", expr: ["==", sumExpr(d.cells), sumExpr(base.cells)] });
                else first.set(d.text, d);
            }
            const reps = [...first.values()];
            reps.forEach((a, i) =>
                reps
                    .slice(i + 1)
                    .forEach((b) =>
                        rules.push({ name: "Ciphered sum", expr: ["!=", sumExpr(a.cells), sumExpr(b.cells)] }),
                    ),
            );
        } else
            warnings.push(
                "the rules name ciphered sum dots, but the stored solution does not fit them, so they were left out",
            );
    }

    if (numbers.length > 0) {
        const wantSum = SUM_DOT.test(o.rulesText) && !CIPHER.test(o.rulesText);
        const wantQuad = QUAD.test(o.rulesText);
        const sumFits = numbers.every((d) => sumOf(d, o) === Number(d.text));
        const quadFits = numbers.every((d) =>
            [...d.text].every((ch) => d.cells.some((c) => o.solution[c] === Number(ch))),
        );
        const both = wantSum && wantQuad && sumFits && quadFits;
        const useSum = sumFits && (wantSum || (!wantQuad && !quadFits));
        const useQuad = quadFits && (wantQuad || (!wantSum && !useSum));
        if (useSum || both) {
            warnings.push(`${numbers.length} dot(s) were read as sum dots because the stored solution fits it`);
            for (const d of numbers) rules.push({ name: "Sum dot", expr: ["==", sumExpr(d.cells), Number(d.text)] });
        }
        if (useQuad || both) {
            warnings.push(`${numbers.length} dot(s) were read as quadruples because the stored solution fits it`);
            for (const d of numbers)
                specs.push({
                    use: "quadruple",
                    cells: [...d.cells],
                    values: [...d.text].map(Number).sort((a, b) => a - b),
                });
        }
        if (!useSum && !useQuad && !both)
            warnings.push(
                `${numbers.length} dot(s) with numbers were left out: no rule that the importer knows fits them`,
            );
    }
    return { rules, specs, warnings };
};
