/**
 * The rules that a coloured line can mean, as expressions over the cells of the line. SudokuPad and f-puzzles both
 * draw these lines, so the two importers share the rules.
 */

import type { Expr } from "@/engine/runtime/expression.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";

export type RuleOut = { name: string; expr: Expr };

export type LineRuleKind =
    | "palindrome"
    | "renban"
    | "whisper"
    | "parity"
    | "nabner"
    | "entropic"
    | "modular"
    | "closeWhisper"
    | "doubleArrow"
    | "zipper";

export type LineContext = {
    /** The grid size, which is also the largest digit. */
    size: number;
    /** The smallest difference on a German whisper. */
    whisperMin: number;
    /** The largest difference on a "Chinese whisper", when the rules say. */
    closeMax?: number;
    /** What was already made, so that a pair or triple that two lines share is made once. Share it between lines. */
    seen: Set<string>;
};

const V = (c: CellId): Expr => ["value", c];
const SUM = (cells: readonly CellId[]): Expr => ["sum", ["cells", [...cells]]];
const COUNT = (cells: readonly CellId[], pred: Expr): Expr => ["count", ["cells", [...cells]], pred];

/** A rule for each pair of neighbours on the line, made once for a pair. */
const pairs = (kind: string, cells: readonly CellId[], seen: Set<string>, make: (a: CellId, b: CellId) => RuleOut) => {
    const out: RuleOut[] = [];
    for (let i = 1; i < cells.length; i++) {
        const [a, b] = [cells[i - 1], cells[i]];
        const key = `${kind}:${[a, b].sort().join("|")}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(make(a, b));
    }
    return out;
};

/** Entropic and modular lines: every three cells in a row hold one digit from each group. */
const tripleRules = (kind: "entropic" | "modular", cells: CellId[], ctx: LineContext): RuleOut[] => {
    const { size: N, seen } = ctx;
    // Every three cells in a row: one digit from each third of the digits (entropic), or one of each
    // remainder mod 3 (modular).
    const third = N / 3;
    const groups: Expr[] =
        kind === "entropic"
            ? [
                  ["<=", "$", third],
                  ["and", [">", "$", third], ["<=", "$", 2 * third]],
                  [">", "$", 2 * third],
              ]
            : [0, 1, 2].map((r): Expr => [
                  "or",
                  ...Array.from({ length: N }, (_, i) => i + 1)
                      .filter((d) => d % 3 === r)
                      .map((d): Expr => ["==", "$", d]),
              ]);
    const out: RuleOut[] = [];
    for (let i = 2; i < cells.length; i++) {
        const t = [cells[i - 2], cells[i - 1], cells[i]];
        const key = `${kind}:${[...t].sort().join("|")}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
            name: kind === "entropic" ? "Entropic line" : "Modular line",
            expr: ["and", ...groups.map((g): Expr => ["==", COUNT(t, g), 1])],
        });
    }
    return out;
};

export const lineRules = (kind: LineRuleKind, cells: CellId[], ctx: LineContext): RuleOut[] => {
    const { size: N, seen } = ctx;
    switch (kind) {
        case "palindrome":
            return Array.from({ length: Math.floor(cells.length / 2) }, (_, i) => ({
                name: "Palindrome",
                expr: ["==", V(cells[i]), V(cells[cells.length - 1 - i])] as Expr,
            }));
        case "renban": {
            const out: RuleOut[] = [{ name: "Renban line", expr: ["allDifferent", ["cells", cells]] }];
            for (let i = 0; i < cells.length; i++)
                for (let j = i + 1; j < cells.length; j++)
                    out.push({
                        name: "Renban line",
                        expr: [
                            "and",
                            ["<=", ["-", V(cells[i]), V(cells[j])], cells.length - 1],
                            ["<=", ["-", V(cells[j]), V(cells[i])], cells.length - 1],
                        ],
                    });
            return out;
        }
        case "whisper":
            return pairs("whisper", cells, seen, (a, b) => ({
                name: "German whispers",
                expr: ["or", [">=", ["-", V(a), V(b)], ctx.whisperMin], [">=", ["-", V(b), V(a)], ctx.whisperMin]],
            }));
        case "parity":
            return pairs("parity", cells, seen, (a, b) => ({
                name: "Parity line",
                expr: [
                    "==",
                    COUNT(
                        [a, b],
                        [
                            "or",
                            ...Array.from({ length: N }, (_, i) => i + 1)
                                .filter((d) => d % 2 === 1)
                                .map((d): Expr => ["==", "$", d]),
                        ],
                    ),
                    1,
                ],
            }));
        case "nabner":
            // No digit twice, and no two digits that are neighbours in value.
            return [
                { name: "Nabner line", expr: ["allDifferent", ["cells", cells]] },
                ...cells.flatMap((a, i) =>
                    cells.slice(i + 1).map((b) => ({
                        name: "Nabner line",
                        expr: ["and", ["!=", ["-", V(a), V(b)], 1], ["!=", ["-", V(b), V(a)], 1]] as Expr,
                    })),
                ),
            ];
        case "entropic":
        case "modular":
            return tripleRules(kind, cells, ctx);
        case "closeWhisper": {
            const max = ctx.closeMax ?? 0;
            return cells.slice(1).map((b, i) => ({
                name: "Chinese whispers",
                expr: ["and", ["<=", ["-", V(cells[i]), V(b)], max], ["<=", ["-", V(b), V(cells[i])], max]] as Expr,
            }));
        }
        case "doubleArrow":
            return [
                {
                    name: "Double arrow",
                    expr: ["==", ["+", V(cells[0]), V(cells[cells.length - 1])], SUM(cells.slice(1, -1))],
                },
            ];
        case "zipper": {
            const half = Math.floor(cells.length / 2);
            const key = `zipper:${cells.join("|")}`;
            if (seen.has(key)) return [];
            seen.add(key);
            const out: RuleOut[] = [];
            for (let i = 1; i < half; i++)
                out.push({
                    name: "Zipper line",
                    expr: [
                        "==",
                        ["+", V(cells[0]), V(cells[cells.length - 1])],
                        ["+", V(cells[i]), V(cells[cells.length - 1 - i])],
                    ],
                });
            if (cells.length % 2 === 1)
                out.push({
                    name: "Zipper line",
                    expr: ["==", V(cells[half]), ["+", V(cells[0]), V(cells[cells.length - 1])]],
                });
            return out;
        }
    }
};

/**
 * Region sum line: box borders cut the line. The pieces inside one box are one segment, and a cell that the line
 * crosses twice counts once. (A loop that comes back onto itself then has one piece, not two.) Each segment after the
 * first has the sum of the first. `segments` is how many pieces the line has.
 */
export const regionSumRules = (
    cells: readonly CellId[],
    boxOf: (c: CellId) => string,
    seen: Set<string>,
): { rules: RuleOut[]; segments: number } => {
    const parent = new Map<CellId, CellId>(cells.map((c) => [c, c]));
    const find = (x: CellId): CellId => {
        let r = x;
        while (parent.get(r) !== r) r = parent.get(r) as CellId;
        return r;
    };
    for (let i = 1; i < cells.length; i++)
        if (boxOf(cells[i - 1]) === boxOf(cells[i])) parent.set(find(cells[i - 1]), find(cells[i]));
    const segs = new Map<CellId, CellId[]>();
    for (const c of cells) {
        const root = find(c);
        const seg = segs.get(root) ?? [];
        if (!seg.includes(c)) seg.push(c);
        segs.set(root, seg);
    }
    const all = [...segs.values()];
    const rules: RuleOut[] = [];
    for (const seg of all.slice(1)) {
        const key = `${all[0].join(",")}|${seg.join(",")}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rules.push({ name: "Region sum line", expr: ["==", SUM(all[0]), SUM(seg)] });
    }
    return { rules, segments: all.length };
};
