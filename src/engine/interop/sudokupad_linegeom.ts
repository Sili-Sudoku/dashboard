import { type Pt, sgn } from "./sudokupad_helpers.ts";

// --- lines ---------------------------------------------------------------------

/** The line colours of this puzzle (see its rules text) and the rule that each one means. */
export const LINE_KINDS: Readonly<Record<string, "region" | "whisper" | "renban" | "entropic" | "parity" | "thermo">> =
    {
        "#2ecbff": "region",
        "#66f57c": "whisper",
        "#f067f0": "renban",
        "#e4bfbb": "entropic",
        "#ee4b2b": "parity",
        "#cccccc": "thermo",
    };
/** The text names cages that list digits: each listed digit appears in the cage. */
export const ZONES = /\bzones?\b|each digit listed|digits? (?:listed|written) [^.]*(?:appears?|in the cage)/i;
/** The text names between lines. Their circles are drawn like arrow circles and their lines in grey. */
export const BETWEEN_TEXT = /between lines?/i;
export const DOUBLE_ARROW = /double[- ]arrows?/i;
/** "Hot friendly cells": a cell that holds its row, column or box number has a value one more than its digit. */
export const HOT_FRIENDLY = /friendly cells? have (?:a )?value (?:of )?1 more|hot friendly/i;
export const BETWEEN_COLOR = "#dadaef";
export type LineKind = "region" | "whisper" | "renban" | "entropic" | "parity" | "thermo";

/** What the rules text says about coloured lines: "Green lines ... are German Whispers" gives green -> whisper.
 *  Only the kinds that the importer can build, and only when the sentence names both the colour and the rule. */
export const lineKindsFromRules = (rules: string): Map<string, LineKind> => {
    const out = new Map<string, LineKind>();
    for (const sentence of rules.split(/[.\n]+/)) {
        const colour = /\b(red|orange|yellow|green|cyan|blue|purple|pink|grey|gray)\b/i
            .exec(sentence)?.[1]
            .toLowerCase();
        const kind: LineKind | undefined = /german whisper/i.test(sentence)
            ? "whisper"
            : /renban/i.test(sentence)
              ? "renban"
              : /entropic/i.test(sentence)
                ? "entropic"
                : /region sum/i.test(sentence)
                  ? "region"
                  : undefined;
        if (colour && kind) out.set(colour === "gray" ? "grey" : colour, kind);
    }
    return out;
};
/** Thick lines are drawn this many times thinner than SudokuPad's pixel width, in cell units. */
export const PX = 64;

export class Skip extends Error {}

/** The cells that a polyline passes, in order. It steps one cell at a time. Cells outside the grids are skipped. */
export const expandStraightPolyline = (pts: readonly Pt[], inGrid: (r: number, c: number) => boolean): Pt[] => {
    const out: Pt[] = [];
    const add = (r: number, c: number) => {
        const last = out[out.length - 1];
        if (inGrid(r, c) && !(last && last[0] === r && last[1] === c)) out.push([r, c]);
    };
    add(Math.floor(pts[0][0]), Math.floor(pts[0][1]));
    for (let i = 1; i < pts.length; i++) {
        const [a, b] = pts[i - 1];
        const [x, y] = pts[i];
        const dr = x - a;
        const dc = y - b;
        if (!(dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc))) throw new Skip("a bent segment");
        const n = Math.round(Math.max(Math.abs(dr), Math.abs(dc)));
        for (let k = 1; k <= n; k++) add(Math.floor(a + sgn(dr) * k), Math.floor(b + sgn(dc) * k));
    }
    return out;
};

/**
 * The cells that a line visits. Most lines run through cell centres in straight steps. Some are drawn as smooth curves
 * (waypoints at 3.833, 4.167, ...): then each waypoint is in the cell the line is passing through, and a jump
 * along a row, column or diagonal visits the cells between.
 */
export const expandPolyline = (pts: readonly Pt[], inGrid: (r: number, c: number) => boolean): Pt[] => {
    try {
        return expandStraightPolyline(pts, inGrid);
    } catch (err) {
        if (!(err instanceof Skip)) throw err;
    }
    const out: Pt[] = [];
    let last: Pt | undefined;
    for (const [pr, pc] of pts) {
        const cell: Pt = [Math.floor(pr), Math.floor(pc)];
        if (last && last[0] === cell[0] && last[1] === cell[1]) continue;
        if (last) {
            const dr = cell[0] - last[0];
            const dc = cell[1] - last[1];
            if (!(dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc))) throw new Skip("a bent segment");
            const n = Math.max(Math.abs(dr), Math.abs(dc));
            for (let k = 1; k < n; k++) {
                const step: Pt = [last[0] + sgn(dr) * k, last[1] + sgn(dc) * k];
                if (inGrid(step[0], step[1])) out.push(step);
            }
        }
        if (inGrid(cell[0], cell[1])) out.push(cell);
        last = cell;
    }
    return out;
};
