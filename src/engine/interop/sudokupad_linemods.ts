/**
 * Rules that the rules text puts on every drawn line, whatever its colour means: "a line of length N cannot hold the
 * digit N", "the digits on each line sum to 20", "all lines have the same sum", "digits on a line share a parity".
 * Each rule is added only when the text names it and the stored solution obeys it, so it cannot remove the puzzle's
 * own solution. A line whose colour means nothing else is a "plain" line: such a rule is the only thing it carries.
 */

import type { Expr } from "@/engine/runtime/expression.ts";
import type { RuleOut } from "@/engine/interop/sudokupad_linerules.ts";

export type ModLine = {
    cells: readonly string[];
    /** The colour, for a line that is drawn in a colour of its own (antagonist lines tell two colours apart). */
    color?: string;
};

export type ModOptions = {
    size: number;
    solution: Readonly<Record<string, number>>;
    rulesText: string;
};

type Mod = {
    name: string;
    /** The text names the rule (and the number, if it has one). */
    match: (text: string) => string | undefined;
    /** Does every line obey it in the stored solution? */
    fits: (lines: readonly ModLine[], d: (c: string) => number, param: string, o: ModOptions) => boolean;
    rules: (lines: readonly ModLine[], param: string, o: ModOptions) => RuleOut[];
    /** Does the rule carry a line that has no other meaning? */
    carriesPlainLines: boolean;
};

const sumOf = (cells: readonly string[], d: (c: string) => number) => cells.reduce((s, c) => s + d(c), 0);
const V = (c: string): Expr => ["value", c];
const odd = (cells: readonly string[], size: number): Expr => [
    "count",
    ["cells", [...cells]],
    ["or", ...Array.from({ length: Math.ceil(size / 2) }, (_, i): Expr => ["==", "$", 2 * i + 1])],
];

const MODS: readonly Mod[] = [
    {
        name: "a line of length N cannot hold the digit N",
        match: (t) =>
            /length N\b[^.]*\b(not|n't)\b[^.]*\b(contain|include|have)\b[^.]*\bdigit N\b/i.test(t) ? "" : undefined,
        fits: (lines, d) => lines.every((l) => l.cells.every((c) => d(c) !== l.cells.length)),
        rules: (lines, _p, o) =>
            lines
                .filter((l) => l.cells.length <= o.size)
                .flatMap((l) =>
                    l.cells.map((c) => ({ name: "Line length", expr: ["!=", V(c), l.cells.length] as Expr })),
                ),
        carriesPlainLines: false,
    },
    {
        name: "each line sums to a total",
        match: (t) =>
            /each line (?:sums?|adds?(?: up)?) to (\d+)|on each line sum to (\d+)/i.exec(t)?.slice(1).find(Boolean),
        fits: (lines, d, p) => lines.every((l) => sumOf(l.cells, d) === Number(p)),
        rules: (lines, p) =>
            lines.map((l) => ({
                name: "Line sum",
                expr: ["==", ["sum", ["cells", [...l.cells]]], Number(p)] as Expr,
            })),
        carriesPlainLines: true,
    },
    {
        name: "all lines have the same sum",
        match: (t) =>
            /(all|every) lines? (have|share|with) (the )?same sum|lines all (have|share) the same sum/i.test(t)
                ? ""
                : undefined,
        fits: (lines, d) => lines.length > 1 && lines.every((l) => sumOf(l.cells, d) === sumOf(lines[0].cells, d)),
        rules: (lines) =>
            lines.slice(1).map((l) => ({
                name: "Equal line sums",
                expr: ["==", ["sum", ["cells", [...l.cells]]], ["sum", ["cells", [...lines[0].cells]]]] as Expr,
            })),
        carriesPlainLines: true,
    },
    {
        name: "digits on a line have the same parity",
        match: (t) => (/same (odd\/even )?parity/i.test(t) && /\bline/i.test(t) ? "" : undefined),
        fits: (lines, d) => lines.every((l) => l.cells.every((c) => d(c) % 2 === d(l.cells[0]) % 2)),
        rules: (lines, _p, o) =>
            lines.flatMap((l) =>
                l.cells.slice(1).map((c, i) => ({
                    name: "Same parity",
                    // Two cells of one parity hold 0 or 2 odd digits, never 1.
                    expr: ["!=", odd([l.cells[i], c], o.size), 1] as Expr,
                })),
            ),
        carriesPlainLines: true,
    },
    {
        name: "every three neighbours on a line have a sum among them",
        match: (t) => (/triple[- ]sum|sum to the third/i.test(t) ? "" : undefined),
        fits: (lines, d) =>
            lines.every((l) =>
                l.cells.every((_, i) => {
                    if (i < 2) return true;
                    const [a, b, c] = [d(l.cells[i - 2]), d(l.cells[i - 1]), d(l.cells[i])];
                    return a + b === c || a + c === b || b + c === a;
                }),
            ),
        rules: (lines) =>
            lines.flatMap((l) =>
                l.cells.flatMap((_, i): RuleOut[] => {
                    if (i < 2) return [];
                    const [a, b, c] = [l.cells[i - 2], l.cells[i - 1], l.cells[i]];
                    return [
                        {
                            name: "Triple sum",
                            expr: [
                                "or",
                                ["==", ["+", V(a), V(b)], V(c)],
                                ["==", ["+", V(a), V(c)], V(b)],
                                ["==", ["+", V(b), V(c)], V(a)],
                            ],
                        },
                    ];
                }),
            ),
        carriesPlainLines: true,
    },
    {
        name: "the digit in the Nth cell of an index line is the position of the digit N",
        match: (t) => (/index lines?/i.test(t) ? "" : undefined),
        fits: (lines, d) => lines.every((l) => indexOrder(l.cells, d) !== undefined),
        rules: (lines, _p, o) => {
            const seen = new Set<string>();
            return lines.flatMap((l): RuleOut[] => {
                const cells = indexOrder(l.cells, (c) => o.solution[c]);
                const key = cells?.join();
                if (!cells || key === undefined || seen.has(key)) return [];
                seen.add(key);
                const n = cells.length;
                return cells.flatMap((c, i): RuleOut[] => [
                    ...(n < o.size ? [{ name: "Index line", expr: ["<=", V(c), n] as Expr }] : []),
                    ...Array.from({ length: n }, (_, k): RuleOut => ({
                        name: "Index line",
                        expr: ["implies", ["==", V(c), k + 1], ["==", V(cells[k]), i + 1]],
                    })),
                ]);
            });
        },
        carriesPlainLines: true,
    },
    {
        name: "a digit on a line of one colour is not on a line of the other colour",
        match: (t) => (/antagonist/i.test(t) ? "" : undefined),
        fits: (lines, d) => {
            const groups = antagonists(lines);
            return groups.length === 2 && groups[0].every((a) => groups[1].every((b) => d(a) !== d(b)));
        },
        rules: (lines) => {
            const [one, two] = antagonists(lines);
            return one.flatMap((a) => two.map((b) => ({ name: "Antagonist lines", expr: ["!=", V(a), V(b)] as Expr })));
        },
        carriesPlainLines: true,
    },
];

/**
 * An index line counts from the diamond, which is at one end: the digit in the Nth cell is where the digit N is. Of
 * the two directions, the one that the stored solution obeys.
 */
const indexOrder = (cells: readonly string[], d: (c: string) => number): string[] | undefined => {
    const holds = (cs: readonly string[]) =>
        cs.every((c, i) => d(c) >= 1 && d(c) <= cs.length && d(cs[d(c) - 1]) === i + 1);
    return [[...cells], [...cells].reverse()].find(holds);
};

/** The cells of each colour of line, when the lines have colours of their own. */
const antagonists = (lines: readonly ModLine[]): string[][] => {
    const byColor = new Map<string, Set<string>>();
    for (const l of lines) if (l.color) byColor.set(l.color, new Set([...(byColor.get(l.color) ?? []), ...l.cells]));
    return [...byColor.values()].map((cells) => [...cells]);
};

export type ModResult = {
    rules: RuleOut[];
    warnings: string[];
    /** Plain lines were given a rule, so they are not "left out". */
    carriesPlainLines: boolean;
};

export const lineModifiers = (lines: readonly ModLine[], o: ModOptions): ModResult => {
    const result: ModResult = { rules: [], warnings: [], carriesPlainLines: false };
    if (lines.length === 0) return result;
    const solved = lines.every((l) => l.cells.every((c) => o.solution[c] !== undefined));
    const d = (c: string) => o.solution[c];
    for (const mod of MODS) {
        const param = mod.match(o.rulesText);
        if (param === undefined) continue;
        if (!solved || !mod.fits(lines, d, param, o)) {
            result.warnings.push(`the rules say ${mod.name}, but the stored solution breaks it, so it was left out`);
            continue;
        }
        result.rules.push(...mod.rules(lines, param, o));
        result.warnings.push(`the rules say ${mod.name}, which was added because the stored solution obeys it`);
        if (mod.carriesPlainLines) result.carriesPlainLines = true;
    }
    return result;
};

const DELIMITED = /delimited counting|how many times that digit appears on (?:the|that|its) (?:attached )?line/i;

/**
 * Delimited counting: the digit in a circle on a line says how many times that digit appears on the line, the circle
 * included. A circle on several lines counts on each of them.
 */
export const delimitedCounting = (
    lines: readonly ModLine[],
    circles: readonly string[],
    o: ModOptions,
): { rules: RuleOut[]; warnings: string[] } => {
    if (circles.length === 0 || !DELIMITED.test(o.rulesText)) return { rules: [], warnings: [] };
    const attached = circles.flatMap((c) => lines.filter((l) => l.cells.includes(c)).map((l) => ({ c, l })));
    const holds = ({ c, l }: { c: string; l: ModLine }) => {
        const d = o.solution[c];
        return d !== undefined && l.cells.filter((x) => o.solution[x] === d).length === d;
    };
    if (attached.length === 0 || !attached.every(holds))
        return {
            rules: [],
            warnings: [
                "the rules name delimited counting, but the stored solution does not fit it, so it was left out",
            ],
        };
    const rules = attached.flatMap(({ c, l }) =>
        Array.from({ length: o.size }, (_, i): RuleOut => ({
            name: "Delimited counting",
            expr: [
                "implies",
                ["==", ["value", c], i + 1],
                ["==", ["count", ["cells", [...l.cells]], ["==", "$", i + 1]], i + 1],
            ],
        })),
    );
    return {
        rules,
        warnings: [`${circles.length} circle(s) were read as delimited counting because the stored solution fits it`],
    };
};

/** The name of a colour as a setter would say it ("green"), from "#rrggbb". */
export const hueName = (color: string): string => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d < 0.1 || max < 0.15) return max > 0.85 ? "white" : max < 0.15 ? "black" : "grey";
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return h < 15 || h >= 345
        ? "red"
        : h < 45
          ? "orange"
          : h < 70
            ? "yellow"
            : h < 165
              ? "green"
              : h < 200
                ? "cyan"
                : h < 260
                  ? "blue"
                  : h < 300
                    ? "purple"
                    : "pink";
};
