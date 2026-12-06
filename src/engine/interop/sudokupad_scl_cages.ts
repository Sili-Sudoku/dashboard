import { cageRulesFor, sayCounts } from "@/engine/interop/sudokupad_cages.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { isRecord } from "./sudokupad_read.ts";
import { cellId, parseCell, points, V, SUM, COUNT } from "./sudokupad_helpers.ts";
import { ZONES, HOT_FRIENDLY } from "./sudokupad_linegeom.ts";
import type { Ctx1, Ctx10 } from "./sudokupad_scl_context.ts";

/** Stage 3 of the SCL import. */
export const readCages = (c: Ctx1) => {
    const {
        warn,
        cages,
        rulesText,
        killerOk,
        inGrid,
        constraints,
        objects,
        labelledCages,
        questionCages,
        hotCages,
        plainCages,
        unlabelledCages,
    } = c;
    // Cages: killer cages (hidden "region" and "rowcol" cages are the sudoku rules).
    for (const cage of cages) {
        if (!isRecord(cage) || cage.hidden === true || cage.type !== undefined) continue;
        if (cage.cells === undefined && typeof cage.value === "string") continue; // title, rules or solution text
        const pts = points(cage.cells);
        if (!pts || pts.some((p) => !inGrid(p[0], p[1]))) {
            warn("a cage with cells outside the grids was left out");
            continue;
        }
        const cells = pts.map((p) => cellId(p[0], p[1]));
        if (!killerOk) {
            const label = typeof cage.value === "string" || typeof cage.value === "number" ? String(cage.value) : "";
            if (/^\d+$/.test(label) && HOT_FRIENDLY.test(rulesText)) {
                hotCages.push({ cells, sum: Number(label) });
                constraints.push({ use: "killer", cells });
            } else if (/^\d+$/.test(label)) labelledCages.push({ cells, label });
            else if (label === "") plainCages.push(cells);
            else {
                objects.push({
                    kind: "cage",
                    cells,
                    label,
                    style: { stroke: "var(--cage)", strokeWidth: 0.02, dashed: true, z: 2 },
                });
                warn(
                    "a cage was drawn without a rule: the rules do not describe killer sums, so its label has another meaning",
                );
            }
            continue;
        }
        const sum = cage.value === undefined ? undefined : Number(cage.value);
        if (cage.value === "?") {
            // "All cages with a ? contain the same digit": read below, when the stored solution can check it.
            questionCages.push(cells);
            constraints.push({ use: "killer", cells });
        } else if (sum !== undefined && !Number.isInteger(sum)) {
            warn(`cage ${cells[0]}: the sum "${String(cage.value)}" is not a number`);
            constraints.push({ use: "killer", cells });
        } else if (sum !== undefined && HOT_FRIENDLY.test(rulesText)) {
            // The sum is of values, not digits: a friendly cell counts one more. Read below, with the solution.
            hotCages.push({ cells, sum });
            constraints.push({ use: "killer", cells });
        } else {
            constraints.push(sum === undefined ? { use: "killer", cells } : { use: "killer", cells, sum });
            if (sum === undefined) unlabelledCages.push(cells);
        }
    }

    return {};
};

/** Stage 9 of the SCL import. */
export const readSpecialCages = (c: Ctx10) => {
    const {
        warn,
        N,
        rulesText,
        inGrid,
        objects,
        rule,
        labelledCages,
        unlabelledCages,
        countCircles,
        arrowShafts,
        solution,
    } = c;
    // Cages with no number, where the rules say that no two cages have the same total.
    if (
        unlabelledCages.length > 1 &&
        solution &&
        /\b(different|distinct|unique)\s+(total|sum)|sums? (are|is) different/i.test(rulesText)
    ) {
        const sol = solution;
        const totals = unlabelledCages.map((cs) => cs.reduce((t, c) => t + (sol[c] ?? 0), 0));
        if (new Set(totals).size === totals.length) {
            warn(
                `${unlabelledCages.length} cages without a number were read as having different totals, as the rules say`,
            );
            for (let i = 0; i < unlabelledCages.length; i++)
                for (let j = i + 1; j < unlabelledCages.length; j++)
                    rule("Different cage totals", ["!=", SUM(unlabelledCages[i]), SUM(unlabelledCages[j])]);
        }
    }

    // Cages whose number does not mean a killer sum: the stored solution says what it means.
    if (labelledCages.length > 0) {
        const sol = solution;
        const withDigits = sol ? labelledCages.map((c) => ({ ...c, digits: c.cells.map((id) => sol[id]) })) : undefined;
        const found = withDigits?.every((c) => c.digits.every((d) => d !== undefined))
            ? cageRulesFor(withDigits, /repeat/i.test(rulesText), ZONES.test(rulesText))
            : [];
        if (found.length === 0) {
            for (const { cells, label } of labelledCages)
                objects.push({
                    kind: "cage",
                    cells,
                    label,
                    style: { stroke: "var(--cage)", strokeWidth: 0.02, dashed: true, z: 2 },
                });
            warn(
                `${labelledCages.length} cage(s) were drawn without a rule: no rule that the importer knows fits their numbers`,
            );
        } else {
            warn(
                `${labelledCages.length} cage(s) were read with the rules: ${found.join(", ")} (the stored solution fits them)`,
            );
            for (const { cells, label } of labelledCages) {
                objects.push({
                    kind: "cage",
                    cells,
                    label,
                    style: { stroke: "var(--cage)", strokeWidth: 0.02, dashed: true, z: 2 },
                });
                if (found.includes("sum")) rule("Cage sum", ["==", SUM(cells), Number(label)]);
                if (found.includes("distinct")) rule("Cage distinct", ["allDifferent", ["cells", [...cells]]]);
                if (found.includes("zone"))
                    for (const ch of new Set(label)) rule("Zone", ["!=", COUNT(cells, ["==", "$", Number(ch)]), 0]);
                if (found.includes("say"))
                    for (const [digit, count] of sayCounts(label))
                        rule("Look and say", ["==", COUNT(cells, ["==", "$", digit]), count]);
            }
        }
    }

    // Primesweeper: a circled digit is the number of primes in the 3x3 block around it, itself included.
    if (countCircles.length > 0) {
        const around = (id: CellId): CellId[] => {
            const [r, c] = parseCell(id);
            const out: CellId[] = [];
            for (let a = r - 1; a <= r + 1; a++)
                for (let b = c - 1; b <= c + 1; b++) if (inGrid(a, b)) out.push(cellId(a, b));
            return out;
        };
        const isPrime = (n: number) =>
            n > 1 && Array.from({ length: n - 2 }, (_, k) => k + 2).every((d) => n % d !== 0);
        const primes = Array.from({ length: N }, (_, k) => k + 1).filter(isPrime);
        const fits = solution
            ? countCircles.every((c) => around(c).filter((x) => isPrime(solution?.[x] ?? 0)).length === solution?.[c])
            : false;
        if (/\bprimes?\b/i.test(rulesText) && fits) {
            warn(
                `${countCircles.length} circles were read as primesweeper because the rules say so and the stored solution fits`,
            );
            for (const c of countCircles)
                rule("Primesweeper", [
                    "==",
                    V(c),
                    ["count", ["cells", around(c)], ["or", ...primes.map((p): Expr => ["==", "$", p])]],
                ]);
        } else warn(`${countCircles.length} circles were left out: no rule that the importer knows fits them`);
    }

    // "Non-repeating arrows": no digit twice on a shaft.
    if (
        arrowShafts.length > 0 &&
        /non-?repeating arrows?|arrows?[^.]*(?:can ?n[o']?t|may not|must not) repeat/i.test(rulesText)
    ) {
        const distinct = arrowShafts.every((sh) => new Set(sh.map((c) => solution?.[c])).size === sh.length);
        if (solution && distinct) {
            warn("the rules name non-repeating arrows, which was added because the stored solution obeys it");
            for (const sh of arrowShafts)
                if (sh.length > 1) rule("Non-repeating arrow", ["allDifferent", ["cells", sh]]);
        } else warn("the rules name non-repeating arrows, but the stored solution breaks it, so it was left out");
    }
    return {};
};
