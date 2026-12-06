/** Reading of the raw f-puzzles data that SudokuPad serves: keys, colours, and the joining of line pieces. */

import { toProjectCell } from "@/engine/interop/fpuzzles_format.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";

/** Keys that only decorate the board, or the player's tools. They have no rule. */
const COSMETIC = new Set(["rectangle", "text", "successMessage", "disabledlogic", "truecandidatesoptions"]);

/** The keys this file reads. The caller drops the "not supported" warning for them. */
export const READ_KEYS = new Set(["renban", "whispers", "regionsumline", "nabner", "line", "cage", ...COSMETIC]);

/** The key that already carries the meaning of a `line` that an f-puzzles export drew for it. */
export const DRAWN_FOR: readonly [RegExp, string][] = [
    [/renban/i, "renban"],
    [/whisper/i, "whispers"],
    [/region/i, "regionsumline"],
    [/nabner/i, "nabner"],
    [/thermo/i, "thermometer"],
    [/palindrome/i, "palindrome"],
    [/between/i, "betweenline"],
    [/arrow/i, "arrow"],
];

export const COLORS: Readonly<Record<string, string>> = {
    renban: "#f067f0",
    whispers: "#67f067",
    regionsumline: "#2ecbff",
    nabner: "#ffd75a",
};

export type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
export const items = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []);

export const linesOf = (clue: Raw): CellId[][] => {
    const out: CellId[][] = [];
    for (const line of Array.isArray(clue.lines) ? clue.lines : []) {
        if (!Array.isArray(line)) continue;
        const cells = line.map((c) => (typeof c === "string" ? toProjectCell(c) : undefined));
        if (cells.every((c): c is CellId => c !== undefined)) out.push(cells);
    }
    return out;
};

/**
 * f-puzzles draws one long line as several pieces that meet at their ends. Pieces that meet at a cell where exactly
 * two pieces end are one line, and so are the pieces that those make.
 */
export const joinPieces = (pieces: readonly (readonly CellId[])[]): CellId[][] => {
    const lines = pieces.map((p) => [...p]);
    for (let again = true; again;) {
        again = false;
        const ends = new Map<CellId, number>();
        for (const l of lines) for (const c of new Set([l[0], l[l.length - 1]])) ends.set(c, (ends.get(c) ?? 0) + 1);
        const through = (c: CellId) => lines.some((l) => l.slice(1, -1).includes(c));
        for (let i = 0; i < lines.length && !again; i++)
            for (let j = i + 1; j < lines.length && !again; j++) {
                const [a, b] = [lines[i], lines[j]];
                for (const [x, y] of [
                    [a, b],
                    [a, [...b].reverse()],
                    [[...a].reverse(), b],
                    [[...a].reverse(), [...b].reverse()],
                ]) {
                    const at = x[x.length - 1];
                    if (at !== y[0] || ends.get(at) !== 2 || through(at) || x === y) continue;
                    lines[i] = [...x, ...y.slice(1)];
                    lines.splice(j, 1);
                    again = true;
                    break;
                }
            }
    }
    return lines;
};
