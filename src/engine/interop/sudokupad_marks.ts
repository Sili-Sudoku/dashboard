/**
 * Marks on cells that SudokuPad draws without saying what they mean: letters, and cells tinted in one colour. A
 * letter can mean "the cells with this letter hold one digit" (clones). Marked cells can be smaller than all of their
 * neighbours (minimum) or larger than all of them (maximum), or all odd, or all even. The rules text names the rule,
 * and the stored solution decides which one fits.
 */

import type { CellId } from "@/engine/runtime/geometry.ts";

export type MarkKind = "clone" | "minimum" | "maximum" | "odd" | "even" | "columnIndex" | "rowIndex";

export type Mark = {
    /** The letter, or the colour. */
    key: string;
    cells: readonly CellId[];
};

export type MarkOptions = {
    solution: Readonly<Record<CellId, number>>;
    /** The cells that share an edge with a cell. */
    neighbors: (cell: CellId) => readonly CellId[];
    rulesText: string;
    /** The rules to try, when not all of them. Tinted cells are not clones of each other, for one. */
    kinds?: readonly MarkKind[];
    /** Where a cell is (row and column, counted from 1) and which cell is at a row and column. Indexing needs both. */
    position?: (cell: CellId) => readonly [number, number] | undefined;
    cellAt?: (row: number, col: number) => CellId | undefined;
};

/** Strictest first. */
const ORDER: readonly MarkKind[] = ["clone", "columnIndex", "rowIndex", "minimum", "maximum", "even", "odd"];

const NAMED: Readonly<Record<MarkKind, RegExp>> = {
    clone: /clone|same digit|identical/i,
    minimum: /minimum|smaller than (all|every)|lower than (all|every)|less than (all|every)/i,
    maximum:
        /maximum|larger than (all|every)|greater than (all|every)|bigger than (all|every)|higher than (all|every)/i,
    even: /\beven\b/i,
    odd: /\bodd\b/i,
    columnIndex: /\bindex|where the \d+ goes/i,
    rowIndex: /\bindex|where the \d+ goes/i,
};

const digit = (o: MarkOptions, c: CellId): number | undefined => o.solution[c];

/** Does the rule hold for the cells of the marks? `undefined`: these marks cannot test it. */
const fits = (kind: MarkKind, marks: readonly Mark[], o: MarkOptions): boolean | undefined => {
    const cells = marks.flatMap((m) => m.cells);
    if (cells.some((c) => digit(o, c) === undefined)) return undefined;
    switch (kind) {
        case "clone": {
            const groups = marks.filter((m) => m.cells.length >= 2);
            if (groups.length === 0) return undefined;
            return groups.every((m) => m.cells.every((c) => digit(o, c) === digit(o, m.cells[0])));
        }
        case "minimum":
        case "maximum":
            return cells.every((c) =>
                o.neighbors(c).every((n) => {
                    const [a, b] = [digit(o, c), digit(o, n)];
                    return a === undefined || b === undefined || (kind === "minimum" ? a < b : a > b);
                }),
            );
        case "columnIndex":
        case "rowIndex": {
            // A marked cell in column X that holds V says that the X is in column V of its row (or row V of its column).
            if (!o.position || !o.cellAt) return undefined;
            return cells.every((c) => {
                const pos = o.position?.(c);
                const v = digit(o, c);
                if (!pos || v === undefined) return false;
                const [row, col] = pos;
                const other = kind === "columnIndex" ? o.cellAt?.(row, v) : o.cellAt?.(v, col);
                return other !== undefined && digit(o, other) === (kind === "columnIndex" ? col : row);
            });
        }
        case "even":
        case "odd":
            return cells.every((c) => (digit(o, c) as number) % 2 === (kind === "even" ? 0 : 1));
    }
};

export type MarkGuess = { kind: MarkKind; alsoFits: MarkKind[] };

/**
 * What a set of marks means, or undefined. A mark with one cell proves little: unless the text names the rule, a rule
 * is only read when it is tested by at least two cells.
 */
export const guessMarks = (marks: readonly Mark[], o: MarkOptions): MarkGuess | undefined => {
    const cells = marks.flatMap((m) => m.cells);
    const survivors = ORDER.filter((kind) => {
        if (o.kinds && !o.kinds.includes(kind)) return false;
        if (fits(kind, marks, o) !== true) return false;
        return NAMED[kind].test(o.rulesText) || cells.length >= 2;
    });
    if (survivors.length === 0) return undefined;
    const named = survivors.find((k) => NAMED[k].test(o.rulesText)) ?? survivors[0];
    return { kind: named, alsoFits: survivors.filter((k) => k !== named) };
};
