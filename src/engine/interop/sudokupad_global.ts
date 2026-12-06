/**
 * Rules that cover the whole grid and leave no mark on a SudokuPad board: the rules text names them and nothing else
 * does. A rule is added only when the text names it and the stored solution obeys it, so it cannot remove the
 * puzzle's own solution.
 */

import type { ConstraintSpec } from "@/engine/runtime/puzzle.ts";

export type GlobalOptions = {
    size: number;
    solution: Readonly<Record<string, number>>;
    rulesText: string;
    /** The cell at a row and column of the sudoku (counted from 0), if there is one. */
    cellAt: (row: number, col: number) => string | undefined;
    /** The shape of the boxes, when they are all the same rectangle. */
    box?: { boxWidth: number; boxHeight: number };
    /** The `use` names that the puzzle already has, so that a rule is not made twice. */
    have?: ReadonlySet<string>;
};

type Candidate = {
    name: string;
    text: RegExp;
    spec: { use: string };
    /** Does every pair of cells that the rule relates hold values that the rule allows? */
    fits: (o: GlobalOptions) => boolean;
};

/** Every pair of cells a step apart (the steps are listed once for each pair) holds values that `ok` accepts. */
const pairsFit = (o: GlobalOptions, steps: readonly [number, number][], ok: (a: number, b: number) => boolean) => {
    for (let r = 0; r < o.size; r++)
        for (let c = 0; c < o.size; c++) {
            const a = o.solution[o.cellAt(r, c) ?? ""];
            for (const [dr, dc] of steps) {
                const other = o.cellAt(r + dr, c + dc);
                const b = other === undefined ? undefined : o.solution[other];
                if (a !== undefined && b !== undefined && !ok(a, b)) return false;
            }
        }
    return true;
};

const KNIGHT: [number, number][] = [
    [1, 2],
    [2, 1],
    [-1, 2],
    [-2, 1],
];
const KING: [number, number][] = [
    [1, 1],
    [1, -1],
];
const ORTHOGONAL: [number, number][] = [
    [0, 1],
    [1, 0],
];

const CANDIDATES: readonly Candidate[] = [
    {
        name: "anti-knight",
        text: /anti-?knight|knight'?s? move|a knight'?s? move apart/i,
        spec: { use: "antiknight" },
        fits: (o) => pairsFit(o, KNIGHT, (a, b) => a !== b),
    },
    {
        name: "anti-king",
        text: /anti-?king|king'?s? move/i,
        spec: { use: "antiking" },
        // Cells that touch at a corner also differ. (Cells that share an edge are in a row or a column already.)
        fits: (o) => pairsFit(o, KING, (a, b) => a !== b),
    },
    {
        name: "non-consecutive",
        text: /non-?consecutive|(not|never|no) (be )?consecutive|consecutive (digits|values|cells) (may|can|must|do) ?n[o']?t/i,
        spec: { use: "nonconsecutive" },
        fits: (o) => pairsFit(o, ORTHOGONAL, (a, b) => Math.abs(a - b) !== 1),
    },
    {
        name: "disjoint groups",
        text: /disjoint/i,
        spec: { use: "disjointgroups" },
        fits: (o) => {
            if (!o.box) return false;
            const { boxWidth: w, boxHeight: h } = o.box;
            const seen = new Set<string>();
            for (let r = 0; r < o.size; r++)
                for (let c = 0; c < o.size; c++) {
                    const v = o.solution[o.cellAt(r, c) ?? ""];
                    const key = `${(r % h) * w + (c % w)}:${v}`;
                    if (v === undefined) continue;
                    if (seen.has(key)) return false;
                    seen.add(key);
                }
            return true;
        },
    },
];

/** "Orthogonally connected cells may not sum to 7": no two cells that share an edge add up to that number. */
const NO_SUM =
    /(?:orthogonally|adjacent|connected)[^.]*?(?:may not|cannot|can't|do not|must not|never)[^.]*?sum to (\d+)/i;

const noSumRules = (o: GlobalOptions): { specs: ConstraintSpec[]; warnings: string[] } => {
    const target = Number(NO_SUM.exec(o.rulesText)?.[1]);
    if (!Number.isFinite(target)) return { specs: [], warnings: [] };
    if (!pairsFit(o, ORTHOGONAL, (a, b) => a + b !== target))
        return {
            specs: [],
            warnings: [
                `the rules say no two neighbours sum to ${target}, but the stored solution breaks it, so it was left out`,
            ],
        };
    const specs: ConstraintSpec[] = [];
    for (let r = 0; r < o.size; r++)
        for (let c = 0; c < o.size; c++)
            for (const [dr, dc] of ORTHOGONAL) {
                const a = o.cellAt(r, c);
                const b = o.cellAt(r + dr, c + dc);
                if (a && b)
                    specs.push({
                        name: `No sum of ${target}`,
                        rule: ["!=", ["+", ["value", a], ["value", b]], target],
                    });
            }
    return {
        specs,
        warnings: [
            `the rules say no two neighbours sum to ${target}, which was added because the stored solution obeys it`,
        ],
    };
};

/** The global rules that the text names and the solution obeys, and a note for each that the text names but fails. */
export const globalRules = (o: GlobalOptions): { specs: ConstraintSpec[]; warnings: string[] } => {
    const specs: ConstraintSpec[] = [];
    const warnings: string[] = [];
    for (const candidate of CANDIDATES) {
        if (!candidate.text.test(o.rulesText) || o.have?.has(candidate.spec.use)) continue;
        if (candidate.fits(o)) {
            specs.push(candidate.spec);
            warnings.push(`the rules name ${candidate.name}, which was added because the stored solution obeys it`);
        } else warnings.push(`the rules name ${candidate.name}, but the stored solution breaks it, so it was left out`);
    }
    const noSum = noSumRules(o);
    specs.push(...noSum.specs);
    warnings.push(...noSum.warnings);
    return { specs, warnings };
};
