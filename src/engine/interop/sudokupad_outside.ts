/**
 * Clues outside the grid. A cell in a ring around the sudoku holds a number that describes the row or column it
 * looks into (skyscrapers, numbered rooms, X-sums, sandwiches). SudokuPad does not say which rule a ring is: the
 * rules text does, and the stored solution can check it. So the rule is whichever fits every ring cell.
 */

import type { Expr } from "@/engine/runtime/expression.ts";

export type OutsideKind =
    | "sum"
    | "skyscraper"
    | "numberedRooms"
    | "xsum"
    | "sandwich"
    | "beforeOne"
    | "beforeTop"
    | "parityParty"
    | "xsumOrSandwich";

/** Strictest first: the one that removes the most grids. */
const ORDER: readonly OutsideKind[] = [
    "sum",
    "skyscraper",
    "xsum",
    "numberedRooms",
    "sandwich",
    "beforeOne",
    "beforeTop",
    "parityParty",
    "xsumOrSandwich",
];

const NAMED: Readonly<Record<OutsideKind, RegExp>> = {
    sum: /little killer|sum of the digits pointed|diagonal/i,
    skyscraper: /skyscraper/i,
    numberedRooms: /numbered rooms?/i,
    xsum: /x-?\s?sums?/i,
    sandwich: /sandwich/i,
    beforeOne: /before the 1\b/i,
    beforeTop: /(?:clue itself|clue)[^.]*\bthe (?:6|9)\b|before the (?:6|9)\b/i,
    parityParty: /parity[- ]switch|parity party/i,
    xsumOrSandwich: /x-?\s?sums? or sandwich/i,
};

export type OutsideClue = {
    /** The ring cell that holds the number, when the solver places it. */
    cell?: string;
    /** The number, when it is given as text outside the grid. */
    value?: number;
    /** The cells of the row or column it looks into, nearest first. */
    line: readonly string[];
    side: "top" | "bottom" | "left" | "right" | "diagonal";
};

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** Does a clue with this number fit this line of digits? */
export const fitsOutside = (kind: OutsideKind, clue: number, digits: readonly number[]): boolean => {
    const n = digits.length;
    switch (kind) {
        case "sum":
            // A little killer: the digits along the line add up to the clue.
            return sum(digits) === clue;
        case "skyscraper": {
            let tallest = 0;
            let seen = 0;
            for (const d of digits) {
                if (d > tallest) seen++;
                tallest = Math.max(tallest, d);
            }
            return seen === clue;
        }
        case "numberedRooms":
            // The first digit says where to look: the clue is the digit in that position.
            return digits[0] >= 1 && digits[0] <= n && digits[digits[0] - 1] === clue;
        case "xsum":
            return digits[0] >= 1 && digits[0] <= n && sum(digits.slice(0, digits[0])) === clue;
        case "sandwich": {
            const [a, b] = [digits.indexOf(1), digits.indexOf(n)];
            return a >= 0 && b >= 0 && sum(digits.slice(Math.min(a, b) + 1, Math.max(a, b))) === clue;
        }
        case "beforeOne":
        case "beforeTop": {
            const at = digits.indexOf(kind === "beforeOne" ? 1 : n);
            return at >= 0 && sum(digits.slice(0, at)) === clue;
        }
        case "parityParty": {
            // From the nearest cell up to and including the first cell whose parity differs from the one before it.
            const at = digits.findIndex((d, i) => i > 0 && (d + digits[i - 1]) % 2 === 1);
            return at > 0 && sum(digits.slice(0, at + 1)) === clue;
        }
        case "xsumOrSandwich":
            return fitsOutside("xsum", clue, digits) || fitsOutside("sandwich", clue, digits);
    }
};

const V = (c: string): Expr => ["value", c];
/** The number of a clue: given, or the value of its ring cell. */
const clueExpr = (clue: OutsideClue): Expr => clue.value ?? V(clue.cell ?? "");
const SUM = (cells: readonly string[]): Expr => ["sum", ["cells", [...cells]]];

/** The rule for one clue, written so that it holds exactly when the clue fits the line. */
export const outsideRule = (kind: OutsideKind, clue: OutsideClue, size: number): Expr[] => {
    const { line } = clue;
    const cell = clueExpr(clue);
    switch (kind) {
        case "sum":
            return [["==", SUM(line), cell]];
        case "numberedRooms":
            return line.map((_, i): Expr => ["implies", ["==", V(line[0]), i + 1], ["==", cell, V(line[i])]]);
        case "xsum":
            return line.map((_, i): Expr => [
                "implies",
                ["==", V(line[0]), i + 1],
                ["==", cell, SUM(line.slice(0, i + 1))],
            ]);
        case "sandwich": {
            const out: Expr[] = [];
            for (let i = 0; i < line.length; i++)
                for (let j = i + 1; j < line.length; j++) {
                    const inner = line.slice(i + 1, j);
                    const premise: Expr = [
                        "or",
                        ["and", ["==", V(line[i]), 1], ["==", V(line[j]), size]],
                        ["and", ["==", V(line[i]), size], ["==", V(line[j]), 1]],
                    ];
                    out.push(["implies", premise, ["==", cell, inner.length > 0 ? SUM(inner) : 0]]);
                }
            return out;
        }
        case "skyscraper":
            return [["==", ["visible", ["cells", [...line]]], cell]];
        case "beforeOne":
        case "beforeTop": {
            const stop = kind === "beforeOne" ? 1 : size;
            return line.map((_, i): Expr => [
                "implies",
                ["==", V(line[i]), stop],
                ["==", cell, i > 0 ? SUM(line.slice(0, i)) : 0],
            ]);
        }
        case "parityParty": {
            // The first parity switch is at cell i when the cells before it share a parity and cell i breaks it.
            const odd = (a: string, b: string): Expr => [
                "==",
                [
                    "count",
                    ["cells", [a, b]],
                    ["or", ...Array.from({ length: Math.ceil(size / 2) }, (_, k): Expr => ["==", "$", 2 * k + 1])],
                ],
                1,
            ];
            return line.slice(1).map((_, k): Expr => {
                const i = k + 1;
                const steady = line.slice(1, i).map((c, j): Expr => ["not", odd(line[j], c)]);
                return [
                    "implies",
                    ["and", ...steady, odd(line[i - 1], line[i])],
                    ["==", cell, SUM(line.slice(0, i + 1))],
                ];
            });
        }
        case "xsumOrSandwich":
            return [
                ["or", ["and", ...outsideRule("xsum", clue, size)], ["and", ...outsideRule("sandwich", clue, size)]],
            ];
    }
};

/**
 * The rule that fits every clue given, or undefined. A rule of the text's naming wins among the ones that fit.
 */
export const guessOutsideKind = (
    clues: readonly OutsideClue[],
    solution: Readonly<Record<string, number>>,
    rulesText: string,
): { kind: OutsideKind; alsoFits: OutsideKind[]; kinds: OutsideKind[] } | undefined => {
    const numberOf = (c: OutsideClue) => c.value ?? (c.cell === undefined ? undefined : solution[c.cell]);
    const known = clues.filter((c) => numberOf(c) !== undefined && c.line.every((l) => solution[l] !== undefined));
    if (known.length === 0) return undefined;
    const survivors = ORDER.filter((k) =>
        known.every((c) =>
            fitsOutside(
                k,
                numberOf(c) ?? 0,
                c.line.map((l) => solution[l]),
            ),
        ),
    );
    if (survivors.length === 0) return undefined;
    const named = survivors.find((k) => NAMED[k].test(rulesText)) ?? survivors[0];
    // "Clues outside the grid are both Skyscrapers and Numbered Rooms clues": every named rule that fits is one.
    const both = /\b(both|duality)\b/i.test(rulesText) ? survivors.filter((k) => NAMED[k].test(rulesText)) : [];
    return {
        kind: named,
        alsoFits: survivors.filter((k) => k !== named),
        kinds: both.length >= 2 ? both : [named],
    };
};

/**
 * The rules for a set of outside clues. All the clues are tried as one rule, and when that fits none, each side is
 * tried alone. A side that fits no rule is left open, and the notes say so.
 */
export const outsideRules = (
    clues: readonly OutsideClue[],
    solution: Readonly<Record<string, number>>,
    size: number,
    rulesText: string,
): { rules: { name: string; expr: Expr }[]; warnings: string[] } => {
    const rules: { name: string; expr: Expr }[] = [];
    const warnings: string[] = [];
    const apply = (group: readonly OutsideClue[], where: string): boolean => {
        const guess = guessOutsideKind(group, solution, rulesText);
        if (!guess) return false;
        const also = guess.alsoFits.length > 0 ? ` (it also fits: ${guess.alsoFits.join(", ")})` : "";
        warnings.push(
            `the outside cells ${where} were read as "${guess.kinds.join(" and ")}" because the stored solution fits it${also}`,
        );
        for (const kind of guess.kinds)
            for (const clue of group)
                for (const expr of outsideRule(kind, clue, size)) rules.push({ name: kind, expr });
        return true;
    };
    // Liars: two little killer clues point into one diagonal, and exactly one of them is true.
    let rest = clues;
    if (/\bliars?\b/i.test(rulesText)) {
        const diagonal = clues.filter((c) => c.side === "diagonal" && c.value !== undefined);
        const groups = new Map<string, OutsideClue[]>();
        for (const c of diagonal) {
            const key = [...c.line].sort().join("|");
            groups.set(key, [...(groups.get(key) ?? []), c]);
        }
        const total = (c: OutsideClue) => c.line.reduce((t, id) => t + (solution[id] ?? NaN), 0);
        const held = [...groups.values()].every((g) =>
            g.length === 2 ? g.filter((c) => total(c) === c.value).length === 1 : g.every((c) => total(c) === c.value),
        );
        if (diagonal.length > 0 && held) {
            warnings.push(
                "the diagonal clues were read as little killer with liars: of two clues on a diagonal, one is true",
            );
            for (const g of groups.values()) {
                const line = g[0].line;
                if (g.length === 2) {
                    const [a, b] = [g[0].value as number, g[1].value as number];
                    rules.push({
                        name: "sum",
                        expr: [
                            "or",
                            ["and", ["==", SUM(line), a], ["!=", SUM(line), b]],
                            ["and", ["!=", SUM(line), a], ["==", SUM(line), b]],
                        ],
                    });
                } else for (const c of g) rules.push({ name: "sum", expr: ["==", SUM(line), c.value as number] });
            }
            rest = clues.filter((c) => !diagonal.includes(c));
        }
    }
    if (rest.length === 0 || apply(rest, "")) return { rules, warnings };
    for (const side of ["top", "bottom", "left", "right", "diagonal"] as const) {
        const group = rest.filter((c) => c.side === side);
        if (group.length > 0 && !apply(group, `on the ${side}`))
            warnings.push(
                `the outside cells on the ${side} fit no rule that the importer knows, so they are left open`,
            );
    }
    return { rules, warnings };
};
