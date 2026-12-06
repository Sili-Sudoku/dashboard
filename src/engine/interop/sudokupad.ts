/**
 * SudokuPad import. SudokuPad stores a puzzle in its own "scl" format: `scl` + an lz-string (base64) payload of JSON.
 * `https://sudokupad.app/api/puzzle/<id>` returns that text for a short id (see the dev proxy in `vite.config.ts`).
 * This adapter is isolated, like the other files in `src/engine/interop`: nothing in `src/engine/runtime` or `src/engine/definitions`
 * knows the format exists. It is pure. It does not fetch.
 *
 * The scope is what one puzzle ("SudokuCon Banner", 36 9x9 grids, SudokuMaker-authored) uses, and no more:
 * 9x9 grids with standard boxes, killer cages, arrows, thermometers, the five coloured line kinds, between lines,
 * dots, X/V, quadruple circles, emoji extra regions, givens and the solution. The colour of a line selects the rule,
 * and the table of colours (`LINE_KINDS`) is the one that this puzzle's rules text describes.
 * Anything else is reported in `warnings`. The importer never drops data silently.
 *
 * Coordinates in the file are `[row, col]` in cell units, 0-based, so a cell centre is at `.5`.
 * Lines run between cell centres. They jump over cells that are not in a grid.
 */

import { decompressFromBase64 } from "lz-string";

import { importFPuzzles } from "@/engine/interop/fpuzzles.ts";
import { cageRulesFor, sayCounts } from "@/engine/interop/sudokupad_cages.ts";
import { outsideRules, type OutsideClue } from "@/engine/interop/sudokupad_outside.ts";
import { unreadRuleNames } from "@/engine/interop/sudokupad_rules.ts";
import { guessLineKind, type GuessKind } from "@/engine/interop/sudokupad_guess.ts";
import { guessMarks, type Mark, type MarkKind } from "@/engine/interop/sudokupad_marks.ts";
import { globalRules } from "@/engine/interop/sudokupad_global.ts";
import { extraFpuzRules, READ_KEYS } from "@/engine/interop/sudokupad_fpuz.ts";
import { dotRules, type CornerDot } from "@/engine/interop/sudokupad_dots.ts";
import { delimitedCounting, hueName, lineModifiers, type ModLine } from "@/engine/interop/sudokupad_linemods.ts";
import { lineRules, regionSumRules, type LineContext } from "@/engine/interop/sudokupad_linerules.ts";

import { LIMITS } from "@/engine/runtime/serialization.ts";
import { findRectangularBoxes, slugify } from "@/engine/interop/shared.ts";
import { demoteBrokenRules } from "@/engine/interop/sudokupad_demote.ts";
import { drawingObjects } from "@/engine/interop/sudokupad_visual.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import {
    isDefinitionRef,
    isNamedRule,
    type ConstraintSpec,
    type PuzzleDefinition,
    type VisualObject,
} from "@/engine/runtime/puzzle.ts";

export interface SudokuPadImport {
    puzzle: PuzzleDefinition;
    warnings: readonly string[];
}

/** An scl payload. lz-string cannot stop early, so the input has a limit. A real large puzzle is 70 KB. */
const SCL_INPUT_CHARS = 150_000;

const GRID = 9;

// --- reading the input -----------------------------------------------------

// A short id is one path segment (`yq7ne5npni`) or a collection and an id (`adventure/1356-jk`). Keep in step with the dev proxy.
const SHORT_ID = "[A-Za-z0-9_-]{4,40}(?:/[A-Za-z0-9_-]{2,40})?";
const LINK = new RegExp(`^(?:https?://)?(?:www\\.)?sudokupad\\.app/(${SHORT_ID})(?:[/?#].*)?$`);
const BARE_ID = new RegExp(`^${SHORT_ID}$`);

/** The short id of a sudokupad.app link (or a bare id), or undefined if the text is not one. */
export const extractSudokuPadId = (text: string): string | undefined => {
    const t = text.trim();
    const fromLink = LINK.exec(t);
    const id = fromLink ? fromLink[1] : BARE_ID.test(t) ? t : undefined;
    return id && !id.startsWith("scl") ? id : undefined;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The JSON of an scl payload: the text `scl...`, a sudokupad.app link with the data in it, or the decoded JSON. */
// SudokuPad abbreviates a big puzzle (PuzzleZipper): short property names, bare keys, `{}` left out, `t`/`f`, short
// colours. This undoes that and gives plain JSON text.
const ZIPPED_PROPS: Readonly<Record<string, string>> = {
    c: "color",
    ca: "cages",
    ct: "center",
    c1: "borderColor",
    c2: "backgroundColor",
    ce: "cells",
    cs: "cellSize",
    a: "arrows",
    o: "overlays",
    u: "underlays",
    w: "width",
    h: "height",
    v: "value",
    vd: "videos",
    l: "lines",
    r: "rounded",
    re: "regions",
    fs: "fontSize",
    th: "thickness",
    hl: "headLength",
    wp: "wayPoints",
    t: "title",
    te: "text",
    d: "duration",
    d2: "d",
};

const renameProps = (o: unknown): unknown => {
    if (Array.isArray(o)) return o.map(renameProps);
    if (!isRecord(o)) return typeof o === "string" && /^[0-9a-fA-F]{6}$/.test(o) ? `#${o}` : o;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(o)) out[ZIPPED_PROPS[key] ?? key] = renameProps(value);
    return out;
};

const unzipScl = (zipped: string): string => {
    let text = zipped;
    if (!text.includes('"'))
        text = text
            .replace(/\\'/g, "\u2019")
            .replace(/'/g, '"')
            .replace(/\u2019/g, "'");
    // Keep the strings out of the way of the rewrites below.
    const strings: string[] = [];
    text = text
        .split(/("(?:[^"]|\\"\])*")/)
        .map((part, i) => {
            if (i % 2 === 0) return part;
            strings.push(part);
            return `"__{S${strings.length - 1}}__"`;
        })
        .join("");
    text = text
        .replace(/([,{[])([a-zA-Z0-9]+):/g, '$1"$2":')
        .replace(/([,{[])(?=[,}\]])/g, "$1_")
        .replace(/{_}/g, "{}")
        .replace(/([,{[])_/g, "$1{}")
        .replace(/(:)f([,}\]])/g, "$1false$2")
        .replace(/(:)t([,}\]])/g, "$1true$2")
        .replace(/(:)#0([,}\]])/g, '$1"#000000"$2')
        .replace(/(:)#F([,}\]])/g, '$1"#FFFFFF"$2')
        .replace(/(:)([0-9a-fA-F]{6})([,}\]])/g, '$1"#$2"$3')
        .replace(/"__{S([0-9]+)}__"/g, (_, i: string) => strings[Number(i)] ?? "");
    return JSON.stringify(renameProps(JSON.parse(text)));
};

const readScl = (input: unknown): Record<string, unknown> | Error => {
    if (isRecord(input)) return input;
    if (typeof input !== "string") return new Error("expected SudokuPad data (text or JSON)");
    let text = input.trim();
    const link = /sudokupad\.app\/(scl[^\s?#]+)/.exec(text);
    if (link) text = link[1];
    if (text.startsWith("{")) {
        try {
            const parsed: unknown = JSON.parse(text);
            return isRecord(parsed) ? parsed : new Error("the SudokuPad JSON is not an object");
        } catch (err) {
            return new Error(`invalid SudokuPad JSON: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    if (!text.startsWith("scl")) return new Error("not SudokuPad data: expected text that starts with 'scl'");
    if (text.length > SCL_INPUT_CHARS) return new Error("the SudokuPad data is too long");
    let json: string | null = null;
    try {
        json = decompressFromBase64(text.slice(3));
    } catch {
        json = null;
    }
    if (!json) return new Error("cannot unpack the SudokuPad data");
    if (json.length > LIMITS.jsonChars) return new Error("the SudokuPad data is too large when unpacked");
    try {
        let parsed: unknown;
        try {
            parsed = JSON.parse(json);
        } catch {
            parsed = JSON.parse(unzipScl(json));
        }
        return isRecord(parsed) ? parsed : new Error("the SudokuPad data is not an object");
    } catch {
        return new Error("the SudokuPad data is not valid JSON");
    }
};

// --- small helpers ----------------------------------------------------------

type Pt = readonly [number, number]; // [row, col]

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

const cellId = (r: number, c: number): CellId => `r${r + 1}c${c + 1}`;
const parseCell = (id: CellId): Pt => {
    const m = /^r(\d+)c(\d+)$/.exec(id) as RegExpExecArray;
    return [Number(m[1]) - 1, Number(m[2]) - 1];
};

const points = (v: unknown): Pt[] | undefined => {
    const out: Pt[] = [];
    for (const p of list(v)) {
        const r = num(list(p)[0]);
        const c = num(list(p)[1]);
        if (r === undefined || c === undefined) return undefined;
        out.push([r, c]);
    }
    return out.length > 0 ? out : undefined;
};

/** "#rrggbb" for "#rgb", "#rgba", "#rrggbb" or "#rrggbbaa". The alpha is dropped. */
const normalizeColor = (raw: unknown): string | undefined => {
    if (typeof raw !== "string") return undefined;
    const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/i.exec(raw.trim());
    if (ok) {
        // OKLCH to sRGB (Bjorn Ottosson's matrices): enough to say which colour a line is drawn in.
        const [l, c, hue] = [Number(ok[1]) / (ok[2] ? 100 : 1), Number(ok[3]), (Number(ok[4]) * Math.PI) / 180];
        const [a, b] = [c * Math.cos(hue), c * Math.sin(hue)];
        const [l_, m_, s_] = [
            l + 0.3963377774 * a + 0.2158037573 * b,
            l - 0.1055613458 * a - 0.0638541728 * b,
            l - 0.0894841775 * a - 1.291485548 * b,
        ].map((x) => x ** 3);
        const linear = [
            4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
            -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
            -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
        ];
        const hex = linear.map((x) => {
            const v = Math.min(1, Math.max(0, x));
            const g = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
            return Math.round(g * 255)
                .toString(16)
                .padStart(2, "0");
        });
        return `#${hex.join("")}`;
    }
    const m = /^#([0-9a-f]{3,8})$/i.exec(raw.trim());
    if (!m) return undefined;
    let h = m[1].toLowerCase();
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
    return h.length === 6 || h.length === 8 ? `#${h.slice(0, 6)}` : undefined;
};

const sgn = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);
const near = (a: number, b: number, eps = 0.01): boolean => Math.abs(a - b) < eps;

const V = (c: CellId): Expr => ["value", c];
const SUM = (cells: readonly CellId[]): Expr => ["sum", ["cells", [...cells]]];
const COUNT = (cells: readonly CellId[], pred: Expr): Expr => ["count", ["cells", [...cells]], pred];

// --- the grids ---------------------------------------------------------------

interface Grid {
    id: string;
    row: number;
    col: number;
}

/** The 9x9 grids, found from the hidden "region" cages (they are the 3x3 boxes). */
const findGrids = (cages: readonly unknown[]): Grid[] | Error => {
    const seen = new Map<string, Grid>();
    for (const cage of cages) {
        if (!isRecord(cage) || cage.type !== "region") continue;
        const pts = points(cage.cells);
        if (!pts || pts.length !== 9) return new Error("a region that is not 3x3 boxes is not supported");
        const r0 = Math.min(...pts.map((p) => p[0]));
        const c0 = Math.min(...pts.map((p) => p[1]));
        const box = pts.every((p) => p[0] - r0 < 3 && p[1] - c0 < 3);
        if (!box || (r0 % 10) % 3 !== 0 || (c0 % 10) % 3 !== 0)
            return new Error("only standard 3x3 boxes are supported");
        const gr = Math.floor(r0 / 10) * 10;
        const gc = Math.floor(c0 / 10) * 10;
        seen.set(`${gr},${gc}`, { id: "", row: gr, col: gc });
    }
    if (seen.size === 0) return new Error("no 9x9 grid found: the data has no box regions");
    const grids = [...seen.values()].sort((a, b) => a.row - b.row || a.col - b.col);
    grids.forEach((g, i) => (g.id = `g${i + 1}`));
    return grids;
};

/** A single puzzle: one square grid (up to 9x9) whose boxes are listed in a top-level "regions". */
const singleGrid = (data: Record<string, unknown>): { size: number; offset: number; groups: CellId[][] } | Error => {
    const rows = list(data.cells).length;
    const cols = list(list(data.cells)[0]).length;
    if (rows !== cols || rows < 2) return new Error(`only square grids are supported (${rows}x${cols})`);
    // The sudoku fills the whole canvas, or it sits inside a ring of outside cells (clues, or digits to place).
    const regions = list(data.regions);
    const size = points(regions[0])?.length ?? rows;
    const offset = size === rows ? 0 : size === rows - 2 ? 1 : -1;
    if (offset < 0) return new Error("the regions are not all the same size as the grid");
    if (size < 2 || size > 9) return new Error(`only square grids from 2x2 to 9x9 are supported (${size}x${size})`);
    const seen = new Set<CellId>();
    const groups: CellId[][] = [];
    for (const region of regions) {
        const pts = points(region);
        if (
            !pts ||
            pts.length !== size ||
            pts.some(
                ([r, c]) =>
                    !Number.isInteger(r) ||
                    !Number.isInteger(c) ||
                    r < offset ||
                    c < offset ||
                    r >= offset + size ||
                    c >= offset + size,
            )
        )
            return new Error("the regions are not all the same size as the grid");
        const ids = pts.map(([r, c]) => cellId(r, c));
        if (ids.some((id) => seen.has(id))) return new Error("two regions share a cell");
        ids.forEach((id) => seen.add(id));
        groups.push(ids);
    }
    if (seen.size !== size * size) return new Error("the regions do not cover the grid");
    return { size, offset, groups };
};

// --- lines ---------------------------------------------------------------------

/** The line colours of this puzzle (see its rules text) and the rule that each one means. */
const LINE_KINDS: Readonly<Record<string, "region" | "whisper" | "renban" | "entropic" | "parity" | "thermo">> = {
    "#2ecbff": "region",
    "#66f57c": "whisper",
    "#f067f0": "renban",
    "#e4bfbb": "entropic",
    "#ee4b2b": "parity",
    "#cccccc": "thermo",
};
/** The text names cages that list digits: each listed digit appears in the cage. */
const ZONES = /\bzones?\b|each digit listed|digits? (?:listed|written) [^.]*(?:appears?|in the cage)/i;
/** The text names between lines. Their circles are drawn like arrow circles and their lines in grey. */
const BETWEEN_TEXT = /between lines?/i;
const DOUBLE_ARROW = /double[- ]arrows?/i;
/** "Hot friendly cells": a cell that holds its row, column or box number has a value one more than its digit. */
const HOT_FRIENDLY = /friendly cells? have (?:a )?value (?:of )?1 more|hot friendly/i;
const BETWEEN_COLOR = "#dadaef";
type LineKind = "region" | "whisper" | "renban" | "entropic" | "parity" | "thermo";

/** What the rules text says about coloured lines: "Green lines ... are German Whispers" gives green -> whisper.
 *  Only the kinds that the importer can build, and only when the sentence names both the colour and the rule. */
const lineKindsFromRules = (rules: string): Map<string, LineKind> => {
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
const PX = 64;

class Skip extends Error {}

/** The cells that a polyline passes, in order. It steps one cell at a time. Cells outside the grids are skipped. */
const expandStraightPolyline = (pts: readonly Pt[], inGrid: (r: number, c: number) => boolean): Pt[] => {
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
const expandPolyline = (pts: readonly Pt[], inGrid: (r: number, c: number) => boolean): Pt[] => {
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

// --- the import ------------------------------------------------------------------

/**
 * Cages of one shape (cut and moved, not turned) hold the same digits in the same places. The pairs of cells that must
 * be equal, or undefined when the stored solution does not fit that.
 */
const cloneRules = (
    cages: readonly CellId[][],
    solution: Readonly<Record<CellId, number>>,
): [CellId, CellId][] | undefined => {
    const shapes = new Map<string, CellId[][]>();
    for (const cells of cages) {
        const pts = cells.map(parseCell).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const [r0, c0] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
        const key = pts.map(([r, c]) => `${r - r0},${c - c0}`).join(";");
        shapes.set(key, [...(shapes.get(key) ?? []), pts.map(([r, c]) => cellId(r, c))]);
    }
    const pairs: [CellId, CellId][] = [];
    for (const group of shapes.values())
        for (const other of group.slice(1))
            group[0].forEach((cell, i) => {
                pairs.push([cell, other[i]]);
            });
    if (pairs.length === 0) return undefined;
    return pairs.every(([a, b]) => solution[a] === solution[b]) ? pairs : undefined;
};

const EMOJI_REGIONS: Readonly<Record<string, string>> = { "🌧": "raincloud", "🏵": "rose", "⚽": "football" };

/**
 * A SudokuPad puzzle: `scl` data, or `fpuz` data (the f-puzzles format with a prefix, which SudokuPad serves for the
 * puzzles that were made there). A puzzle without a stored solution is refused: nothing could check that the
 * import is the same puzzle, and a puzzle that has none is a sign of unfinished data.
 */
export const importSudokuPad = (
    input: unknown,
    options: { sourceId?: string; demote?: boolean } = {},
): SudokuPadImport | Error => {
    const text = typeof input === "string" ? input.trim() : "";
    let imported = text.startsWith("fpuz") ? importFpuz(text.slice(4), options) : importScl(input, options);
    if (imported instanceof Error) return imported;
    if (!imported.puzzle.solution) return new Error("this puzzle has no stored solution, so it cannot be imported");
    const demoted =
        options.demote === false ? { puzzle: imported.puzzle, warnings: [] } : demoteBrokenRules(imported.puzzle);
    if (demoted.puzzle !== imported.puzzle || demoted.warnings.length > 0)
        imported = { ...imported, puzzle: demoted.puzzle, warnings: [...imported.warnings, ...demoted.warnings] };
    const builtNames = imported.puzzle.constraints.map((k) =>
        isNamedRule(k) ? (k.name ?? "") : isDefinitionRef(k) ? k.use : "",
    );
    const unread = unreadRuleNames(imported.puzzle.metadata.description ?? "", builtNames);
    if (unread.length === 0) return imported;
    const names = unread.map((n) => `"${n}"`).join(", ");
    return {
        ...imported,
        warnings: [...imported.warnings, `the rules name ${names}, which are not imported: recreate them by hand`],
    };
};

const importFpuz = (payload: string, options: { sourceId?: string }): SudokuPadImport | Error => {
    if (payload.length > SCL_INPUT_CHARS) return new Error("the SudokuPad data is too long");
    // SudokuPad serves the payload URL-encoded when it has `+`, `/` or `=` in it.
    let decoded = payload;
    try {
        decoded = decodeURIComponent(payload);
    } catch {
        // Not URL-encoded after all: use it as it is.
    }
    const result = importFPuzzles(decoded);
    if (result instanceof Error) return result;
    const { metadata } = result.puzzle;
    // The clue types that the f-puzzles importer ignores.
    let raw: unknown;
    try {
        raw = JSON.parse(decompressFromBase64(decoded) ?? "null");
    } catch {
        raw = undefined;
    }
    const geometry = result.puzzle.geometry as { width?: number; boxWidth?: number; boxHeight?: number };
    const regionOf = new Map<CellId, string>();
    for (const [name, cells] of Object.entries(result.puzzle.regions ?? {}))
        for (const c of cells as CellId[]) regionOf.set(c, name);
    const boxOf = (id: CellId): string => {
        const named = regionOf.get(id);
        if (named !== undefined) return named;
        const m = /^r(\d+)c(\d+)$/.exec(id);
        if (!m || !geometry.boxWidth || !geometry.boxHeight) return "none";
        return `${Math.floor((Number(m[1]) - 1) / geometry.boxHeight)}:${Math.floor((Number(m[2]) - 1) / geometry.boxWidth)}`;
    };
    const extra = isRecord(raw)
        ? extraFpuzRules(raw, {
              size: geometry.width ?? GRID,
              solution: result.puzzle.solution,
              rulesText: result.puzzle.metadata.description ?? "",
              boxOf,
          })
        : undefined;
    // Rules over the whole grid that only the rules text names.
    const size = geometry.width ?? GRID;
    const global = result.puzzle.solution
        ? globalRules({
              size,
              solution: result.puzzle.solution,
              rulesText: result.puzzle.metadata.description ?? "",
              cellAt: (r, c) => (r >= 0 && c >= 0 && r < size && c < size ? `r${r + 1}c${c + 1}` : undefined),
              box:
                  geometry.boxWidth && geometry.boxHeight && regionOf.size === 0
                      ? { boxWidth: geometry.boxWidth, boxHeight: geometry.boxHeight }
                      : undefined,
              have: new Set(result.puzzle.constraints.filter(isDefinitionRef).map((k) => String(k.use))),
          })
        : undefined;
    const puzzle: PuzzleDefinition = {
        ...result.puzzle,
        metadata: { ...metadata, ...(options.sourceId ? { source: `https://sudokupad.app/${options.sourceId}` } : {}) },
        ...(extra && extra.objects.length > 0 ? { objects: [...(result.puzzle.objects ?? []), ...extra.objects] } : {}),
        ...(extra && extra.rules.length > 0 ? { constraints: [...result.puzzle.constraints, ...extra.rules] } : {}),
    };
    const kept = result.warnings.filter((w) => {
        const key = /^the importer does not support clue type "(.+)" and ignores it$/.exec(w)?.[1];
        return key === undefined || !READ_KEYS.has(key);
    });
    return { puzzle, warnings: [...kept, ...(extra?.warnings ?? []), ...(global?.warnings ?? [])] };
};

const importScl = (input: unknown, options: { sourceId?: string }): SudokuPadImport | Error => {
    const data = readScl(input);
    if (data instanceof Error) return data;
    const meta: Record<string, unknown> = isRecord(data.metadata) ? { ...data.metadata } : {};
    // The abbreviated format keeps the title, rules and solution as "key: text" cages with no cells.
    for (const cage of list(data.cages)) {
        if (!isRecord(cage) || cage.cells !== undefined || typeof cage.value !== "string") continue;
        const m = /^(\w+):\s*([\s\S]*)$/.exec(cage.value);
        if (m && meta[m[1]] === undefined) meta[m[1]] = m[2];
    }
    const warnings: string[] = [];
    const warn = (msg: string) => {
        if (warnings.length < 60) warnings.push(msg);
        else if (warnings.length === 60) warnings.push("…more warnings left out");
    };

    const cages = list(data.cages);
    // Two layouts. The banner is many 9x9 grids, found from hidden "region" cages. A single puzzle is one grid with
    // its boxes listed in a top-level "regions".
    const single = !cages.some((c) => isRecord(c) && c.type === "region") && list(data.regions).length > 0;
    let grids: Grid[];
    let N = GRID;
    let boxGroups: CellId[][] = [];
    let canvasOffset = 0;
    if (single) {
        const one = singleGrid(data);
        if (one instanceof Error) return one;
        N = one.size;
        boxGroups = one.groups;
        grids = [{ id: "g1", row: one.offset, col: one.offset }];
        canvasOffset = one.offset;
    } else {
        const found = findGrids(cages);
        if (found instanceof Error) return found;
        grids = found;
    }
    const rowsN = list(data.cells).length;
    const colsN = list(list(data.cells)[0]).length;
    if (grids.length * N * N > LIMITS.cells) return new Error("too many cells");
    const boxIndex = new Map<CellId, number>();
    boxGroups.forEach((group, i) => group.forEach((id) => boxIndex.set(id, i)));
    const rulesText = typeof meta.rules === "string" ? meta.rules : "";
    const ruleKinds = lineKindsFromRules(rulesText);
    // A cage or a dot is only a killer cage or a Kropki dot if the rules text does not say otherwise. Cages can carry
    // a look-and-say label and dots can be sum dots with a cipher. Without rules text the usual meaning is kept.
    // A rule can change what a cell's value is ("friendly cells have value 1 more than their digit"). Sums and
    // differences then do not use the digits, and the importer does not model that.
    const valueShift =
        /\bvalues?\b[^.]*\b(more|less|greater|fewer|higher|lower) than (their|its|the|a) (digit|number)/i.test(
            rulesText,
        );
    const killerOk =
        !valueShift &&
        (!rulesText.trim() ||
            (!/look[- ]and[- ]say/i.test(rulesText) && /killer|cages?[^.]*\bsum|sum[^.]*\bcages?/i.test(rulesText)));
    const kropkiOk =
        !valueShift && (!rulesText.trim() || /\bkropki|\bconsecutive|\bratio\b|white dot|black dot/i.test(rulesText));
    const statedWhisper = /difference of at least (\d+)/i.exec(rulesText);
    // "Slow" thermometers may stay level.
    const slowThermo = /\bslow\b|non-?decreas|not decrease|remain the same|stay the same|may repeat along/i.test(
        rulesText,
    );
    const closeStated = /difference of at most (\d+)/i.exec(rulesText);
    const closeWhisperMax = closeStated ? Number(closeStated[1]) : undefined;
    const whisperMin = statedWhisper ? Number(statedWhisper[1]) : Math.ceil(N / 2);

    const gridCells = new Set<string>();
    const gridAt = new Map<string, number>();
    grids.forEach((g, gi) => {
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                gridCells.add(`${g.row + r},${g.col + c}`);
                gridAt.set(`${g.row + r},${g.col + c}`, gi);
            }
    });
    // Outside the sudoku, a ring of cells that hold a digit (clues, or digits to place): the cells where the stored
    // solution has a digit.
    const ringCells: Pt[] = [];
    if (canvasOffset > 0 && typeof meta.solution === "string" && meta.solution.length === rowsN * colsN) {
        for (let r = 0; r < rowsN; r++)
            for (let c = 0; c < colsN; c++) {
                const inner = r >= canvasOffset && r < canvasOffset + N && c >= canvasOffset && c < canvasOffset + N;
                const ch = meta.solution[r * colsN + c];
                if (!inner && /[1-9]/.test(ch) && Number(ch) <= N) {
                    ringCells.push([r, c]);
                    gridCells.add(`${r},${c}`);
                }
            }
    }
    const inGrid = (r: number, c: number) => gridCells.has(`${r},${c}`);
    const boxOf = (id: CellId): string => {
        if (single) return `0:${boxIndex.get(id) ?? "none"}`;
        const [r, c] = parseCell(id);
        const gi = gridAt.get(`${r},${c}`) ?? -1;
        const g = grids[gi];
        return g ? `${gi}:${Math.floor((r - g.row) / 3)}:${Math.floor((c - g.col) / 3)}` : "none";
    };
    const cellAtPoint = (r: number, c: number): CellId => cellId(Math.floor(r), Math.floor(c));
    /** A drawing that no rule explains is still drawn, so that the player sees it. */
    const drawn = (item: Record<string, unknown>, under: boolean): void => {
        const at = points([item.center])?.[0];
        const [width, height] = [num(item.width), num(item.height)];
        if (!at || width === undefined || height === undefined) return;
        const text = typeof item.text === "string" || typeof item.text === "number" ? String(item.text) : undefined;
        const [thickness, fontSize, opacity] = [num(item.thickness), num(item.fontSize), num(item.opacity)];
        objects.push(
            ...drawingObjects({
                at,
                width,
                height,
                rounded: item.rounded === true || (num(item.rounded) ?? 0) > 0,
                fill: normalizeColor(item.backgroundColor),
                border: normalizeColor(item.borderColor),
                borderWidth: thickness === undefined ? undefined : thickness / 64,
                text,
                textColor: normalizeColor(item.color),
                fontSize: fontSize === undefined ? undefined : fontSize / 64,
                opacity,
                under,
            }),
        );
    };
    const edgeCells = (r: number, c: number): [CellId, CellId] | undefined => {
        const rowEdge = Number.isInteger(r) && !Number.isInteger(c); // between a cell above and a cell below
        const colEdge = Number.isInteger(c) && !Number.isInteger(r);
        const a: Pt | undefined = rowEdge ? [r - 1, Math.floor(c)] : colEdge ? [Math.floor(r), c - 1] : undefined;
        const b: Pt | undefined = rowEdge ? [r, Math.floor(c)] : colEdge ? [Math.floor(r), c] : undefined;
        if (!a || !b || !inGrid(a[0], a[1]) || !inGrid(b[0], b[1])) return undefined;
        return [cellId(a[0], a[1]), cellId(b[0], b[1])];
    };

    const constraints: ConstraintSpec[] = [];
    const rules: ConstraintSpec[] = [];
    const objects: VisualObject[] = [];
    const rule = (name: string, expr: Expr) => rules.push({ rule: expr, name });

    const labelledCages: { cells: CellId[]; label: string }[] = [];
    const questionCages: CellId[][] = []; // cages whose sum is a "?"
    const hotCages: { cells: CellId[]; sum: number }[] = []; // cages that sum values of hot friendly cells
    const plainCages: CellId[][] = []; // cages with no label, when the rules do not describe killer sums
    const unlabelledCages: CellId[][] = [];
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

    // Overlays and underlays.
    const overlays = list(data.overlays).filter(isRecord);
    const underlays = list(data.underlays).filter(isRecord);
    const bulbs = overlays.filter((o) => o.width === 0.82 && o.text == null);
    const plainCircles: CellId[] = [];
    const lineCircles = new Set<CellId>(); // circles of width 0.83: on a line, or alone
    const cellDots: CellId[] = []; // small circles in the middle of a cell
    const cornerSquares = new Set<string>(); // "row,col" of the squares where cells meet
    const cornerDots = new Set<string>(); // "row,col" of the dots where cells meet
    const dotTexts: { at: Pt; text: string }[] = []; // the number or letter in a dot
    const quadCircles: { at: Pt; cells: CellId[]; digits: number[] }[] = [];
    const quadDigits: { at: Pt; digit: number }[] = [];
    const betweenEnds = new Set<CellId>();
    // Numbers written just outside the grid, next to a row or column: the clues of skyscrapers, X-sums and the like.
    const edgeClues: OutsideClue[] = [];
    // An arrow drawn outside the grid in a diagonal says that the clue next to it looks along that diagonal.
    const outsideArrows = new Map<string, [number, number]>();
    const usedArrows = new Set<string>();
    const pendingArrows = new Set<string>(); // outside arrows that no circle claims: they wait for a clue
    for (const a of list(data.arrows).filter(isRecord)) {
        const pts = points(a.wayPoints);
        if (!pts || pts.length < 2) continue;
        const [r, c] = pts[0];
        const [dr, dc] = [pts[pts.length - 1][0] - r, pts[pts.length - 1][1] - c];
        if ((r < 0 || c < 0 || r > N || c > N) && Math.abs(dr) > 0.05 && Math.abs(dc) > 0.05)
            outsideArrows.set(`${Math.floor(r)},${Math.floor(c)}`, [Math.sign(dr), Math.sign(dc)]);
    }
    const takeEdgeClue = (at: Pt, text: string | undefined): boolean => {
        if (!single || canvasOffset !== 0 || text === undefined || !/^\d{1,3}$/.test(text)) return false;
        const [r, c] = at;
        const span = Array.from({ length: N }, (_, k) => k);
        const value = Number(text);
        const key = `${Math.floor(r)},${Math.floor(c)}`;
        const way = outsideArrows.get(key);
        if (way) {
            const line: CellId[] = [];
            for (
                let [a, b] = [Math.floor(r) + way[0], Math.floor(c) + way[1]];
                inGrid(a, b);
                [a, b] = [a + way[0], b + way[1]]
            )
                line.push(cellId(a, b));
            if (line.length === 0) return false;
            edgeClues.push({ value, side: "diagonal", line });
            usedArrows.add(key);
            return true;
        }
        if (r < 0 && c > 0 && c < N)
            edgeClues.push({ value, side: "top", line: span.map((k) => cellId(k, Math.floor(c))) });
        else if (r > N && c > 0 && c < N)
            edgeClues.push({ value, side: "bottom", line: [...span].reverse().map((k) => cellId(k, Math.floor(c))) });
        else if (c < 0 && r > 0 && r < N)
            edgeClues.push({ value, side: "left", line: span.map((k) => cellId(Math.floor(r), k)) });
        else if (c > N && r > 0 && r < N)
            edgeClues.push({ value, side: "right", line: [...span].reverse().map((k) => cellId(Math.floor(r), k)) });
        else return false;
        return true;
    };
    for (const o of overlays) {
        const at = points([o.center])?.[0];
        const w = num(o.width);
        if (!at || w === undefined) {
            warn("an overlay without a position was left out");
            continue;
        }
        const text = typeof o.text === "string" || typeof o.text === "number" ? String(o.text) || undefined : undefined;
        const bg = normalizeColor(o.backgroundColor);
        if (w === 0.83 && text === undefined && inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
            // A circle on a line (double arrows) or on its own (counting circles).
            const id = cellAtPoint(at[0], at[1]);
            lineCircles.add(id);
            if (/counting circles?/i.test(rulesText)) plainCircles.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
            continue;
        }
        if (w === 0.82 && text === undefined) {
            // An arrow circle, handled with the arrows. With between lines, it is also the end of a between line.
            const inside = inGrid(Math.floor(at[0]), Math.floor(at[1]));
            if (BETWEEN_TEXT.test(rulesText) && inside) betweenEnds.add(cellAtPoint(at[0], at[1]));
            continue;
        }
        if (takeEdgeClue(at, text)) continue;
        if (w === 0.52 && text === undefined && Number.isInteger(at[0]) && Number.isInteger(at[1])) {
            cornerSquares.add(`${at[0]},${at[1]}`); // a square where cells meet (an intersection clue, say)
            continue;
        }
        const onLattice = Number.isInteger(at[0]) || Number.isInteger(at[1]); // on a cell border or a corner
        if (
            w >= 0.3 &&
            w <= 0.4 &&
            text === undefined &&
            onLattice &&
            !(
                kropkiOk &&
                (bg === "#ffffff" || bg === "#000000") &&
                !(Number.isInteger(at[0]) && Number.isInteger(at[1]))
            )
        ) {
            cornerDots.add(`${at[0]},${at[1]}`); // a dot where cells meet (a sum dot, say)
        } else if (w <= 0.1 && text !== undefined && /^[1-9A-Za-z]\d?$/.test(text)) {
            dotTexts.push({ at, text });
        } else if (w === 0.62) {
            const r = Math.round(at[0]);
            const c = Math.round(at[1]);
            const cells = [
                [r - 1, c - 1],
                [r - 1, c],
                [r, c - 1],
                [r, c],
            ];
            if (!Number.isInteger(at[0]) || !Number.isInteger(at[1]) || cells.some(([a, b]) => !inGrid(a, b)))
                warn(`a quadruple circle at ${at.join(",")} is not on a 2x2 corner of a grid`);
            else quadCircles.push({ at, cells: cells.map(([a, b]) => cellId(a, b)), digits: [] });
        } else if ((text === "V" || text === "X") && w < 0.5) {
            const e = edgeCells(at[0], at[1]);
            if (e) constraints.push({ use: "xv", cells: e, target: text === "V" ? 5 : 10 });
            else warn(`a ${text} at ${at.join(",")} is not between two cells`);
        } else if (kropkiOk && text === undefined && w < 0.4 && (bg === "#ffffff" || bg === "#000000")) {
            const e = edgeCells(at[0], at[1]);
            if (e) constraints.push({ use: bg === "#000000" ? "kropkiRatio" : "kropkiDifference", cells: e });
            else warn(`a dot at ${at.join(",")} is not between two cells`);
        } else if (bg === BETWEEN_COLOR && text === undefined) {
            if (!inGrid(Math.floor(at[0]), Math.floor(at[1])))
                warn(`a between-line circle at ${at.join(",")} is outside the grids`);
            else {
                const id = cellAtPoint(at[0], at[1]);
                betweenEnds.add(id);
                objects.push({
                    kind: "circle",
                    at: id,
                    r: 0.275,
                    style: { fill: "#dadaef", stroke: "#b9b9e6", strokeWidth: 0.02, z: 2 },
                });
            }
        } else if (
            text === undefined &&
            w < 0.4 &&
            bg !== undefined &&
            inGrid(Math.floor(at[0]), Math.floor(at[1])) &&
            !Number.isInteger(at[0]) &&
            !Number.isInteger(at[1])
        ) {
            // A small circle in the middle of a cell (a "yellow circle on a line"). The text says what it means.
            const id = cellAtPoint(at[0], at[1]);
            cellDots.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: w / 2,
                style: { fill: bg, stroke: "#555555", strokeWidth: 0.02, z: 3 },
            });
        } else if (
            text === undefined &&
            ringCells.some(([r, c]) => r === Math.floor(at[0]) && c === Math.floor(at[1]))
        ) {
            // The outline that marks an outside cell: the cell itself is drawn by the board.
        } else {
            drawn(o, false);
            warn(`an overlay of an unknown kind at ${at.join(",")} (width ${w}) was drawn without a rule`);
        }
    }
    // A number in a quadruple circle is a digit of it. A number on a bare dot where cells meet belongs to that dot.
    const sumDots: { at: Pt; text: string }[] = [];
    const intersections: { at: Pt; n: number }[] = [];
    for (const d of dotTexts) {
        const owner = quadCircles.find((q) => near(q.at[0], d.at[0], 0.5) && near(q.at[1], d.at[1], 0.5));
        if (owner && /^[1-9]$/.test(d.text)) quadDigits.push({ at: d.at, digit: Number(d.text) });
        else if (cornerSquares.has(`${d.at[0]},${d.at[1]}`) && /^\d+$/.test(d.text))
            intersections.push({ at: d.at, n: Number(d.text) });
        else if (cornerDots.has(`${d.at[0]},${d.at[1]}`)) sumDots.push(d);
        else {
            objects.push({
                kind: "text",
                at: { x: d.at[1], y: d.at[0] },
                text: d.text,
                style: { fontSize: 0.3, z: 4 },
            });
            warn(`the text "${d.text}" at ${d.at.join(",")} is not in a dot, so it was drawn without a rule`);
        }
    }
    for (const d of quadDigits) {
        const owner = quadCircles.find((q) => near(q.at[0], d.at[0], 0.5) && near(q.at[1], d.at[1], 0.5));
        if (owner) owner.digits.push(d.digit);
        else warn(`a digit ${d.digit} at ${d.at.join(",")} is not in a quadruple circle`);
    }
    for (const q of quadCircles) {
        if (q.digits.length === 0) warn(`the quadruple circle at ${q.at.join(",")} has no digits`);
        else constraints.push({ use: "quadruple", cells: q.cells, values: q.digits.sort((a, b) => a - b) });
    }

    // Underlays: thermometer bulbs, extra-region symbols and the shading behind them.
    const regionCells = new Map<string, CellId[]>();
    const countCircles: CellId[] = []; // small circles that count the primes around them, say
    const symbolMarks = new Map<string, CellId[]>(); // letters on cells
    const tintMarks = new Map<string, CellId[]>(); // cells tinted one colour
    const thermoBulbs = new Set<CellId>(); // where a thermometer starts, when the puzzle draws its bulbs
    for (const u of underlays) {
        const at = points([u.center])?.[0];
        if (!at) continue;
        const text = typeof u.text === "string" ? u.text.replace(/️/g, "") : undefined;
        if (takeEdgeClue(at, text)) continue;
        if (text !== undefined && text !== "") {
            const name = EMOJI_REGIONS[text];
            if (!name && /^\S{1,2}$/.test(text) && inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
                // A letter. What it means is found below from the stored solution.
                symbolMarks.set(text, [...(symbolMarks.get(text) ?? []), cellAtPoint(at[0], at[1])]);
                continue;
            }
            if (!name || !inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
                drawn(u, true);
                warn(`an underlay symbol "${text}" at ${at.join(",")} was drawn without a rule`);
                continue;
            }
            const id = cellAtPoint(at[0], at[1]);
            regionCells.set(name, [...(regionCells.get(name) ?? []), id]);
            objects.push({
                kind: "text",
                at: id,
                text: typeof u.text === "string" ? u.text : text,
                style: { fontSize: 0.55, opacity: 0.8, z: 0 },
            });
        } else if (
            u.width === 0.8 &&
            u.height === 0.8 &&
            (u.rounded === true || normalizeColor(u.backgroundColor) === "#cccccc")
        ) {
            const fill = normalizeColor(u.backgroundColor) ?? "#cccccc";
            thermoBulbs.add(cellAtPoint(at[0], at[1]));
            objects.push({
                kind: "circle",
                at: cellAtPoint(at[0], at[1]),
                r: 0.4,
                style: { fill, stroke: fill, z: 1 },
            });
        } else if (
            u.rounded === true &&
            u.width === u.height &&
            typeof u.width === "number" &&
            u.width >= 0.7 &&
            u.width <= 0.9 &&
            inGrid(Math.floor(at[0]), Math.floor(at[1]))
        ) {
            // A plain circle. What it means is found below from the stored solution.
            const id = cellAtPoint(at[0], at[1]);
            plainCircles.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
        } else if (
            u.rounded === true &&
            u.width === 0.62 &&
            u.height === 0.62 &&
            inGrid(Math.floor(at[0]), Math.floor(at[1]))
        ) {
            // A small circle that counts something around itself (primesweeper). The text says what.
            const id = cellAtPoint(at[0], at[1]);
            countCircles.push(id);
            objects.push({
                kind: "circle",
                at: id,
                r: 0.31,
                style: {
                    fill: normalizeColor(u.backgroundColor) ?? "#c1c273",
                    stroke: "#aaaaaa",
                    strokeWidth: 0.02,
                    z: 1,
                },
            });
        } else if (
            (u.width === 1 || u.width === 0.8) &&
            u.height === u.width &&
            u.rounded !== true &&
            typeof u.backgroundColor === "string" &&
            inGrid(Math.floor(at[0]), Math.floor(at[1]))
        ) {
            // A tinted cell. What the tint means is found below from the stored solution.
            const tint = u.backgroundColor.slice(0, 7).toLowerCase();
            tintMarks.set(tint, [...(tintMarks.get(tint) ?? []), cellAtPoint(at[0], at[1])]);
        } else if (u.width !== 0.9 || normalizeColor(u.backgroundColor) !== "#ffffff") {
            drawn(u, true);
            warn(
                `an underlay of an unknown kind at ${at.join(",")} (${JSON.stringify({ ...u, center: undefined })}) was drawn without a rule`,
            );
        } // else: white shading behind a symbol, no meaning
    }
    const regions: Record<string, CellId[]> = {};
    for (const [name, cells] of [...regionCells].sort(([a], [b]) => a.localeCompare(b))) {
        regions[name] = cells;
        if (cells.length !== N) warn(`the "${name}" region has ${cells.length} cells, not ${N}`);
    }
    let regularBox: { boxWidth: number; boxHeight: number } | undefined;
    let geometry: PuzzleDefinition["geometry"] = {
        type: "composite",
        grids: grids.map((g) => ({ id: g.id, row: g.row, col: g.col, width: N, height: N })),
    };
    if (!single) constraints.unshift({ use: "sudoku", extraRegions: Object.keys(regions) });
    else {
        const rect = findRectangularBoxes(
            N,
            canvasOffset === 0
                ? boxGroups
                : boxGroups.map((g) =>
                      g.map((id) => cellId(parseCell(id)[0] - canvasOffset, parseCell(id)[1] - canvasOffset)),
                  ),
        );
        const extra = Object.keys(regions);
        regularBox = rect;
        // With a ring, the sudoku is a grid inside a composite, and each ring cell is a grid of its own.
        const withRing = (inner: { boxWidth?: number; boxHeight?: number }): PuzzleDefinition["geometry"] => ({
            type: "composite",
            grids: [
                { id: "g1", row: canvasOffset, col: canvasOffset, width: N, height: N, ...inner },
                ...ringCells.map(([r, c]) => ({ id: `o${r}x${c}`, row: r, col: c, width: 1, height: 1 })),
            ],
        });
        if (rect) {
            geometry =
                canvasOffset > 0
                    ? withRing(rect)
                    : { type: "grid", width: N, height: N, boxWidth: rect.boxWidth, boxHeight: rect.boxHeight };
            constraints.unshift(extra.length > 0 ? { use: "sudoku", extraRegions: extra } : { use: "sudoku" });
        } else {
            geometry = canvasOffset > 0 ? withRing({}) : { type: "grid", width: N, height: N };
            boxGroups.forEach((cells, i) => (regions[`fbox:${i + 1}`] = cells));
            constraints.unshift({ use: "sudoku", boxes: false, extraRegions: Object.keys(regions) });
            warn(
                "the regions are irregular (jigsaw). The rules are right, but the box lines drawn are the standard ones",
            );
        }
    }

    // Arrows: the circle at the start of the shaft is the bulb.
    const arrowShafts: CellId[][] = [];
    const cellArrows: { cell: CellId; way: [number, number] }[] = []; // small arrows inside a cell
    const arrowLines: CellId[][] = []; // the bulb and the shaft
    for (const a of list(data.arrows).filter(isRecord)) {
        const pts = points(a.wayPoints);
        if (!pts || pts.length < 2) {
            warn("an arrow without a shaft was left out");
            continue;
        }
        const arrowKey = `${Math.floor(pts[0][0])},${Math.floor(pts[0][1])}`;
        if (usedArrows.has(arrowKey)) continue;
        let best: Pt | undefined;
        let bestD = Infinity;
        for (const b of bulbs) {
            const c = points([b.center])?.[0];
            if (!c) continue;
            const d = Math.hypot(c[0] - pts[0][0], c[1] - pts[0][1]);
            if (d < bestD) [best, bestD] = [c, d];
        }
        if (!best || bestD > 0.6) {
            // Outside the grid, in a diagonal: it may belong to an outside clue, which is read further down.
            const [from, to] = [pts[0], pts[pts.length - 1]];
            const [dy, dx] = [to[0] - from[0], to[1] - from[1]];
            const reach = Math.max(Math.abs(dy), Math.abs(dx));
            if (outsideArrows.has(arrowKey)) pendingArrows.add(arrowKey);
            // The epsilon: an arrow drawn from 0.2 to 0.8 has a reach of 0.6000000000000001 in floating point.
            else if (reach > 0 && reach < 0.6 + 1e-9 && inGrid(Math.floor(from[0]), Math.floor(from[1])))
                // A small arrow inside a cell, pointing along a row, a column or a diagonal.
                cellArrows.push({
                    cell: cellAtPoint(from[0], from[1]),
                    way: [Math.round(dy / reach), Math.round(dx / reach)],
                });
            else warn(`an arrow at ${pts[0].join(",")} has no circle`);
            continue;
        }
        try {
            const cells = expandPolyline([best, ...pts.slice(1)], inGrid).slice(1);
            if (cells.length === 0) throw new Skip("no cells");
            const bulb = cellAtPoint(best[0], best[1]);
            const shaft = cells.map(([r, c]) => cellId(r, c));
            rule("Arrow", ["==", SUM(shaft), V(bulb)]);
            arrowShafts.push(shaft);
            arrowLines.push([bulb, ...shaft]);
            objects.push({
                kind: "line",
                points: [best, ...pts.slice(1)].map((p) => ({ x: p[1], y: p[0] })),
                arrow: true,
                trim: { start: 0.4, end: 0.3 },
                style: { stroke: "#aaaaaa", strokeWidth: 0.05, z: 1 },
            });
        } catch (err) {
            if (!(err instanceof Skip)) throw err;
            warn(`an arrow at ${pts[0].join(",")} was left out: ${err.message}`);
        }
    }
    for (const b of bulbs) {
        const c = points([b.center])?.[0];
        if (c)
            objects.push({
                kind: "circle",
                at: cellAtPoint(c[0], c[1]),
                r: 0.4,
                style: { stroke: "#aaaaaa", fill: "none", strokeWidth: 0.035, z: 1 },
            });
    }

    let solution: Record<CellId, number> | undefined;
    if (typeof meta.solution === "string") {
        if (meta.solution.length === rowsN * colsN) {
            solution = {};
            for (let r = 0; r < rowsN; r++)
                for (let c = 0; c < colsN; c++) {
                    const ch = meta.solution[r * colsN + c];
                    if (inGrid(r, c) && /[1-9]/.test(ch) && Number(ch) <= N) solution[cellId(r, c)] = Number(ch);
                }
            if (Object.keys(solution).length !== gridCells.size) {
                warn("the solution does not fill every cell, so it was left out");
                solution = undefined;
            }
        } else warn("the solution string does not match the size of the board, so it was left out");
    }

    // Letters and tinted cells: the stored solution says what they mean.
    const neighborsOf = (id: CellId): CellId[] => {
        const [r, c] = parseCell(id);
        return [
            [r - 1, c],
            [r + 1, c],
            [r, c - 1],
            [r, c + 1],
        ]
            .filter(([a, b]) => inGrid(a, b))
            .map(([a, b]) => cellId(a, b));
    };
    const readMarks = (what: string, marks: Mark[], kinds?: readonly MarkKind[]) => {
        if (marks.length === 0) return;
        const plain = single && canvasOffset === 0;
        const guess = solution
            ? guessMarks(marks, {
                  solution,
                  neighbors: neighborsOf,
                  rulesText,
                  kinds,
                  position: plain ? (id) => parseCell(id).map((n) => n + 1) as [number, number] : undefined,
                  cellAt: plain ? (r, c) => (inGrid(r - 1, c - 1) ? cellId(r - 1, c - 1) : undefined) : undefined,
              })
            : undefined;
        if (!guess) {
            warn(`${what} were left out: no rule that the importer knows fits them`);
            return;
        }
        const also = guess.alsoFits.length > 0 ? ` (it also fits: ${guess.alsoFits.join(", ")})` : "";
        warn(`${what} were read as "${guess.kind}" because the stored solution fits it${also}`);
        const cells = marks.flatMap((m) => m.cells);
        if (guess.kind === "clone") {
            for (const m of marks) for (const c of m.cells.slice(1)) rule("Clone", ["==", V(m.cells[0]), V(c)]);
            if (/\b(different|distinct)\b/i.test(rulesText) && marks.length > 1) {
                const reps = marks.map((m) => m.cells[0]);
                const differ = new Set(reps.map((c) => solution?.[c])).size === reps.length;
                if (differ) rule("Clone letters differ", ["allDifferent", ["cells", reps]]);
            }
        } else if (guess.kind === "columnIndex" || guess.kind === "rowIndex") {
            for (const c of cells) {
                const [row, col] = parseCell(c).map((n) => n + 1);
                for (let v = 1; v <= N; v++) {
                    const other = guess.kind === "columnIndex" ? cellId(row - 1, v - 1) : cellId(v - 1, col - 1);
                    if (inGrid(...parseCell(other)))
                        rule("Indexing", [
                            "implies",
                            ["==", V(c), v],
                            ["==", V(other), guess.kind === "columnIndex" ? col : row],
                        ]);
                }
            }
        } else if (guess.kind === "minimum" || guess.kind === "maximum") {
            for (const c of cells)
                for (const n of neighborsOf(c))
                    rule(guess.kind === "minimum" ? "Minimum" : "Maximum", [
                        guess.kind === "minimum" ? "<" : ">",
                        V(c),
                        V(n),
                    ]);
        } else for (const c of cells) constraints.push({ use: guess.kind, cell: c });
    };
    if (symbolMarks.size > 0) {
        const marks = [...symbolMarks].map(([key, cells]) => ({ key, cells }));
        readMarks(`${marks.length} underlay symbol(s) (${marks.map((m) => m.key).join(" ")}) on cells`, marks);
        for (const [text, cells] of symbolMarks)
            for (const id of cells)
                objects.push({ kind: "text", at: id, text, style: { fontSize: 0.55, opacity: 0.8, z: 0 } });
    }
    for (const [tint, cells] of tintMarks)
        readMarks(
            `${cells.length} cell(s) tinted ${tint}`,
            [{ key: tint, cells }],
            ["minimum", "maximum", "even", "odd", "columnIndex", "rowIndex"],
        );

    // Rules over the whole grid, which the rules text names.
    if (single && canvasOffset === 0 && solution) {
        const sol = solution;
        const found = globalRules({
            size: N,
            solution: sol,
            rulesText,
            cellAt: (r, c) => (inGrid(r, c) ? cellId(r, c) : undefined),
            box: regularBox,
        });
        for (const spec of found.specs) constraints.push(spec);
        for (const w of found.warnings) warn(w);
    }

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

    // Small arrows in cells: "Search 6" (the digit is the number of steps to the 6) and "Hits" (the digit is the number
    // of cells along the arrow that hold their own distance).
    if (cellArrows.length > 0 && solution && single && canvasOffset === 0) {
        type CellArrow = { cell: CellId; way: [number, number] };
        const alongArrow = (a: CellArrow): CellId[] => {
            const [r, c] = parseCell(a.cell);
            const out: CellId[] = [];
            for (let k = 1; ; k++) {
                const [x, y] = [r + a.way[0] * k, c + a.way[1] * k];
                if (!inGrid(x, y)) return out;
                out.push(cellId(x, y));
            }
        };
        const search = /search (\d)|steps to the (\d)/i.exec(rulesText);
        const target = Number(search?.[1] ?? search?.[2]);
        const hits = /\bhits?\b/i.test(rulesText);
        const sol = (id: CellId) => solution?.[id] ?? 0;
        const searchFits = (a: CellArrow) => {
            const line = alongArrow(a);
            const at = line[sol(a.cell) - 1];
            return at !== undefined && sol(at) === target;
        };
        const hitCount = (a: CellArrow) => alongArrow(a).filter((id, i) => sol(id) === i + 1).length;
        if (search && Number.isFinite(target) && cellArrows.every(searchFits)) {
            warn(`${cellArrows.length} small arrow(s) were read as "search ${target}" because the rules say so`);
            for (const a of cellArrows) {
                const line = alongArrow(a);
                for (let k = 1; k <= N; k++)
                    rule("Search", [
                        "implies",
                        ["==", V(a.cell), k],
                        k <= line.length ? ["==", V(line[k - 1]), target] : ["==", 1, 0],
                    ]);
            }
        } else if (hits && !search && cellArrows.every((a) => hitCount(a) === sol(a.cell))) {
            warn(`${cellArrows.length} small arrow(s) were read as "hits" because the rules say so`);
            for (const a of cellArrows) {
                const line = alongArrow(a);
                const counts = line.map((id, i): Expr => ["count", ["cells", [id]], ["==", "$", i + 1]]);
                rule("Hits", ["==", V(a.cell), counts.length === 0 ? 0 : ["+", ...counts]]);
            }
        } else
            warn(
                `${cellArrows.length} small arrow(s) in cells were left out: no rule that the importer knows fits them`,
            );
        for (const a of cellArrows) {
            const [r, c] = parseCell(a.cell);
            objects.push({
                kind: "line",
                points: [
                    { x: c + 0.5 - a.way[1] * 0.18, y: r + 0.5 - a.way[0] * 0.18 },
                    { x: c + 0.5 + a.way[1] * 0.18, y: r + 0.5 + a.way[0] * 0.18 },
                ],
                arrow: true,
                style: { stroke: "#555555", strokeWidth: 0.04, z: 3 },
            });
        }
    }

    // Unlabelled cages: "digits in a cage match their row, column, box or position in the box, and all cages are
    // given", which also says that no cell outside a cage matches.
    if (plainCages.length > 0) {
        const inCage = new Set(plainCages.flat());
        const box = regularBox;
        const named = /row, column,? (?:and\/or )?box|relative position/i.test(rulesText);
        const cellsOf = [...gridCells].map((k) => k.split(",").map(Number) as [number, number]);
        const targets = (r: number, c: number): number[] => {
            const rowN = r - canvasOffset + 1;
            const colN = c - canvasOffset + 1;
            if (!box) return [rowN, colN];
            const [rr, cc] = [r - canvasOffset, c - canvasOffset];
            const across = N / box.boxWidth;
            return [
                rowN,
                colN,
                Math.floor(rr / box.boxHeight) * across + Math.floor(cc / box.boxWidth) + 1,
                (rr % box.boxHeight) * box.boxWidth + (cc % box.boxWidth) + 1,
            ];
        };
        const fits =
            solution !== undefined &&
            single &&
            named &&
            cellsOf.every(
                ([r, c]) => targets(r, c).includes(solution?.[cellId(r, c)] ?? 0) === inCage.has(cellId(r, c)),
            );
        if (fits) {
            warn(
                "the cages were read as coordinate cages: a digit matches a coordinate exactly in the cells of a cage",
            );
            for (const [r, c] of cellsOf) {
                const id = cellId(r, c);
                const matches = targets(r, c).map((t): Expr => ["==", V(id), t]);
                rule("Coordinates", inCage.has(id) ? ["or", ...matches] : ["not", ["or", ...matches]]);
            }
        } else if (solution && /\bclones?\b/i.test(rulesText) && cloneRules(plainCages, solution)) {
            warn("the cages were read as clones: cages of one shape hold the same digits in the same places");
            for (const [a, b] of cloneRules(plainCages, solution) ?? []) rule("Clone", ["==", V(a), V(b)]);
        } else
            warn(`${plainCages.length} cage(s) with no label were left out: no rule that the importer knows fits them`);
        for (const cells of plainCages)
            objects.push({
                kind: "cage",
                cells,
                style: { stroke: "var(--cage)", strokeWidth: 0.02, dashed: true, z: 2 },
            });
    }

    // Hot friendly cells: the sum of a cage adds up values, and a friendly cell counts one more than its digit.
    if (hotCages.length > 0) {
        // Boxes are numbered in reading order.
        const firsts = boxGroups
            .map((g) => g.map(parseCell).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0])
            .map((p, i) => ({ p, i }))
            .sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1]);
        const boxNumber = new Map<number, number>(firsts.map((f, rank) => [f.i, rank + 1]));
        const friendly = (id: CellId, digit: number): boolean => {
            const [r, c] = parseCell(id);
            return [r - canvasOffset + 1, c - canvasOffset + 1, boxNumber.get(boxIndex.get(id) ?? -1)].includes(digit);
        };
        const value = (id: CellId) => (solution?.[id] ?? 0) + (friendly(id, solution?.[id] ?? 0) ? 1 : 0);
        const fits =
            solution !== undefined &&
            single &&
            hotCages.every((k) => k.cells.reduce((t, id) => t + value(id), 0) === k.sum);
        if (fits) {
            warn(
                `${hotCages.length} cage(s) were read with hot friendly cells: a cell that holds its row, column or box number counts one more`,
            );
            for (const k of hotCages) {
                const terms = k.cells.map((id): Expr => {
                    const [r, c] = parseCell(id);
                    const own = [
                        r - canvasOffset + 1,
                        c - canvasOffset + 1,
                        boxNumber.get(boxIndex.get(id) ?? -1) ?? 0,
                    ];
                    return ["+", V(id), COUNT([id], ["or", ...own.map((t): Expr => ["==", "$", t])])];
                });
                rule("Hot cage sum", ["==", ["+", ...terms], k.sum]);
            }
        } else {
            warn(
                "the rules name hot friendly cells, but the stored solution does not fit, so the cage sums count digits",
            );
            for (const k of hotCages) constraints.push({ use: "killer", cells: k.cells, sum: k.sum });
        }
    }

    // Cages with a "?" for a sum: the text says they all hold one digit.
    if (questionCages.length > 0) {
        const cells = questionCages.flat();
        const digits = new Set(cells.map((c) => solution?.[c]));
        if (/same digit/i.test(rulesText) && solution && digits.size === 1 && !digits.has(undefined)) {
            warn(`${questionCages.length} cage(s) with a "?" were read as holding one digit, because the rules say so`);
            for (const c of cells.slice(1)) rule("Same digit", ["==", V(cells[0]), V(c)]);
        } else
            warn(
                `${questionCages.length} cage(s) with a "?" have no rule that the importer knows, so their sum is open`,
            );
    }

    // Intersections: at least two of the four diagonal sums from a corner equal the number there.
    if (intersections.length > 0 && single && canvasOffset === 0) {
        const rays = (at: Pt): CellId[][] =>
            (
                [
                    [-1, -1],
                    [-1, 1],
                    [1, -1],
                    [1, 1],
                ] as const
            ).map(([dr, dc]) => {
                const out: CellId[] = [];
                for (
                    let [a, b] = [at[0] + (dr < 0 ? -1 : 0), at[1] + (dc < 0 ? -1 : 0)];
                    inGrid(a, b);
                    [a, b] = [a + dr, b + dc]
                )
                    out.push(cellId(a, b));
                return out;
            });
        const total = (cells: CellId[]) => cells.reduce((t, id) => t + (solution?.[id] ?? 0), 0);
        const fits =
            solution !== undefined &&
            /intersections?/i.test(rulesText) &&
            intersections.every((x) => rays(x.at).filter((ray) => total(ray) === x.n).length >= 2);
        if (fits) {
            warn(`${intersections.length} square(s) were read as intersection clues because the rules say so`);
            for (const x of intersections) {
                const sums = rays(x.at).map((ray): Expr => (ray.length > 0 ? SUM(ray) : 0));
                const pairs = sums.flatMap((a, i) =>
                    sums.slice(i + 1).map((b): Expr => ["and", ["==", a, x.n], ["==", b, x.n]]),
                );
                rule("Intersection", ["or", ...pairs]);
                const at = { x: x.at[1], y: x.at[0] };
                objects.push({
                    kind: "rect",
                    at: { x: at.x - 0.2, y: at.y - 0.2 },
                    w: 0.4,
                    h: 0.4,
                    style: { fill: "#ffffff", stroke: "#000000", strokeWidth: 0.02, z: 3 },
                });
                objects.push({ kind: "text", at, text: String(x.n), style: { fontSize: 0.3, z: 4 } });
            }
        } else
            warn(
                `${intersections.length} square(s) at corners were left out: no rule that the importer knows fits them`,
            );
    }

    // Dots where cells meet.
    if (sumDots.length > 0 && single && canvasOffset === 0) {
        const dots: CornerDot[] = sumDots.map((d) => {
            const [r, c] = d.at;
            // On a corner four cells touch the dot, and on a border two do.
            const rows = Number.isInteger(r) ? [r - 1, r] : [Math.floor(r)];
            const cols = Number.isInteger(c) ? [c - 1, c] : [Math.floor(c)];
            return {
                text: d.text,
                cells: rows.flatMap((a) => cols.filter((b) => inGrid(a, b)).map((b) => cellId(a, b))),
            };
        });
        for (const d of sumDots) {
            const at = { x: d.at[1], y: d.at[0] };
            objects.push({
                kind: "circle",
                at,
                r: 0.17,
                style: { fill: "#ffffff", stroke: "#ab7d00", strokeWidth: 0.02, z: 3 },
            });
            objects.push({ kind: "text", at, text: d.text, style: { fontSize: 0.26, z: 4 } });
        }
        const made = solution ? dotRules(dots, { solution, rulesText }) : undefined;
        if (made) {
            for (const r of made.rules) rule(r.name, r.expr);
            constraints.push(...made.specs);
            for (const w of made.warnings) warn(w);
        } else
            warn(`${dots.length} dot(s) with numbers were left out: the puzzle has no stored solution to read them by`);
    }

    // Plain circles. Their rule is not drawn: a digit in a circle says how many circles hold that digit, or that it is
    // odd or even. A grey circle looks like a thermometer bulb, so those are tried for a parity too.
    const parityCircles = [...new Set([...plainCircles, ...thermoBulbs])].filter((c) => {
        const [r, k] = parseCell(c);
        return inGrid(r, k);
    });
    if (parityCircles.length > 0) {
        const holds = (c: CellId) => solution?.[c];
        const counting =
            plainCircles.length > 0 &&
            solution !== undefined &&
            plainCircles.every((c) => plainCircles.filter((o) => holds(o) === holds(c)).length === holds(c));
        const parity = (["odd", "even"] as const).find(
            (word) =>
                new RegExp(`circles?[^.]*\\b${word}\\b`, "i").test(rulesText) &&
                parityCircles.every((c) => (holds(c) ?? 0) % 2 === (word === "odd" ? 1 : 0)),
        );
        if (parity && !(counting && /count|how many circles/i.test(rulesText))) {
            warn(
                `${parityCircles.length} circles were read as "${parity}" because the rules say so and the stored solution fits`,
            );
            for (const c of parityCircles) constraints.push({ use: parity, cell: c });
        } else if (counting) {
            warn(`${plainCircles.length} circles were read as "counting circles" because the stored solution fits it`);
            // A digit is held by none of the circles, or by exactly as many as it says.
            for (let d = 1; d <= N; d++) {
                const held = COUNT(plainCircles, ["==", "$", d]);
                rule("Counting circles", ["or", ["==", held, 0], ["==", held, d]]);
            }
        } else if (plainCircles.length > 0)
            warn(`${plainCircles.length} circles were left without a rule: no rule that the importer knows fits them`);
    }

    // The ring of outside cells: each looks into the row or column it is next to.
    if ((ringCells.length > 0 || edgeClues.length > 0) && solution) {
        const end = canvasOffset + N;
        const inner = (v: number) => v >= canvasOffset && v < end;
        const span = Array.from({ length: N }, (_, k) => canvasOffset + k);
        const clues: OutsideClue[] = [...edgeClues];
        for (const [r, c] of ringCells) {
            const cell = cellId(r, c);
            // An arrow beside the cell turns its look along a diagonal.
            const way = outsideArrows.get(`${r},${c}`);
            const diagonal: CellId[] = [];
            if (way)
                for (let [a, b] = [r + way[0], c + way[1]]; inGrid(a, b); [a, b] = [a + way[0], b + way[1]])
                    diagonal.push(cellId(a, b));
            if (way && diagonal.length > 0) {
                clues.push({ cell, side: "diagonal", line: diagonal });
                usedArrows.add(`${r},${c}`);
            } else if (r < canvasOffset && inner(c))
                clues.push({ cell, side: "top", line: span.map((k) => cellId(k, c)) });
            else if (r >= end && inner(c))
                clues.push({ cell, side: "bottom", line: [...span].reverse().map((k) => cellId(k, c)) });
            else if (c < canvasOffset && inner(r))
                clues.push({ cell, side: "left", line: span.map((k) => cellId(r, k)) });
            else if (c >= end && inner(r))
                clues.push({ cell, side: "right", line: [...span].reverse().map((k) => cellId(r, k)) });
        }
        const made = outsideRules(clues, solution, N, rulesText);
        for (const w of made.warnings) warn(w);
        for (const r of made.rules) rule(r.name, r.expr);
    }

    // Arrows outside the grid with no number: "the sum along the diagonal is a multiple of 5".
    const multiple = Number(/sums?[^.]*\bmultiples? of (\d+)/i.exec(rulesText)?.[1]);
    if (solution && Number.isFinite(multiple) && single && canvasOffset === 0) {
        const lines: CellId[][] = [];
        for (const [key, way] of outsideArrows) {
            if (usedArrows.has(key)) continue;
            const [r, c] = key.split(",").map(Number);
            const line: CellId[] = [];
            for (let [a, b] = [r + way[0], c + way[1]]; inGrid(a, b); [a, b] = [a + way[0], b + way[1]])
                line.push(cellId(a, b));
            if (line.length > 0) lines.push(line);
            usedArrows.add(key);
        }
        const fits = lines.every((l) => l.reduce((t, id) => t + (solution?.[id] ?? 0), 0) % multiple === 0);
        if (lines.length > 0 && fits) {
            warn(`${lines.length} arrow(s) outside the grid were read as "sum is a multiple of ${multiple}"`);
            for (const l of lines) {
                const totals = Array.from(
                    { length: Math.floor((l.length * N) / multiple) },
                    (_, k) => (k + 1) * multiple,
                );
                rule("Multiple", ["or", ...totals.map((t): Expr => ["==", SUM(l), t])]);
            }
        } else if (lines.length > 0)
            warn(
                `the rules name a multiple of ${multiple}, but the stored solution does not fit it, so it was left out`,
            );
    }
    for (const key of pendingArrows)
        if (!usedArrows.has(key)) warn(`an arrow outside the grid at ${key} has no clue, so it was left out`);

    // Lines.
    const lineContext: LineContext = { size: N, whisperMin, closeMax: closeWhisperMax, seen: new Set<string>() };
    // Duality: "Arrows (including the circles) are parity lines".
    if (
        solution &&
        arrowLines.length > 0 &&
        /\barrows?\b/i.test(rulesText) &&
        /\bparity lines?\b/i.test(rulesText) &&
        /\b(both|duality)\b/i.test(rulesText)
    ) {
        const alternates = arrowLines.every((l) =>
            l.every((c, i) => i === 0 || ((solution?.[c] ?? 0) + (solution?.[l[i - 1]] ?? 0)) % 2 === 1),
        );
        if (alternates) {
            warn("the arrows were also read as parity lines, because the rules say so and the stored solution fits");
            for (const l of arrowLines) for (const r of lineRules("parity", l, lineContext)) rule(r.name, r.expr);
        } else warn("the rules call the arrows parity lines, but the stored solution does not fit, so it was left out");
    }
    const regionLines: CellId[][] = [];
    const betweenLines: CellId[][] = [];
    // Lines whose colour the rules text does not explain: the stored solution says which rule fits every line of
    // the colour.
    const guessed = new Map<string, { kind: GuessKind; alsoFits: GuessKind[] }>();
    // Double arrows: a line is cut at its circles, and each piece between two circles is a double arrow.
    const splitAtCircles = (cells: CellId[]): CellId[][] => {
        if (!DOUBLE_ARROW.test(rulesText) || lineCircles.size < 2) return [cells];
        const pieces: CellId[][] = [];
        let cur: CellId[] = [];
        for (const c of cells) {
            cur.push(c);
            if (lineCircles.has(c) && cur.length > 1) {
                pieces.push(cur);
                cur = [c];
            } else if (lineCircles.has(c)) cur = [c];
        }
        return pieces.length > 0 ? pieces : [cells];
    };
    // Antagonist lines are told apart by colour alone: they are not one of the kinds that the guess knows.
    if (solution && !/antagonist|index lines?/i.test(rulesText)) {
        const unexplained = new Map<string, { cells: CellId[] }[]>();
        for (const line of list(data.lines).filter(isRecord)) {
            const pts = points(line.wayPoints);
            const color = normalizeColor(line.color);
            if (!pts || !color || color === "#000000" || color === "#555555" || color === BETWEEN_COLOR) continue;
            if (color === "#aaaaaa" && BETWEEN_TEXT.test(rulesText) && betweenEnds.size > 0) continue;
            if (LINE_KINDS[color] ?? ruleKinds.get(hueName(color))) continue;
            try {
                const cells = expandPolyline(pts, inGrid).map(([r, c]) => cellId(r, c));
                if (cells.length >= 2)
                    unexplained.set(color, [
                        ...(unexplained.get(color) ?? []),
                        ...splitAtCircles(cells).map((piece) => ({ cells: piece })),
                    ]);
            } catch {
                // Reported below, when the line is read.
            }
        }
        for (const [color, colorLines] of unexplained) {
            const guess = guessLineKind(colorLines, {
                size: N,
                closeMax: closeWhisperMax,
                solution,
                whisperMin,
                boxOf,
                bulbs: thermoBulbs,
                rulesText,
            });
            if (guess) {
                guessed.set(color, guess);
                const also = guess.alsoFits.length > 0 ? ` (it also fits: ${guess.alsoFits.join(", ")})` : "";
                warn(
                    `${colorLines.length} line(s) of colour ${color} were read as "${guess.kind}" because the stored solution fits it${also}`,
                );
            }
        }
    }
    const modLines: ModLine[] = []; // every line that a rule from the text can reach
    const plainLines: { cells: CellId[]; color: string; points: number; drawn: { pts: Pt[]; w: number } }[] = []; // lines whose colour means nothing
    for (const line of list(data.lines).filter(isRecord)) {
        const pts = points(line.wayPoints);
        const color = normalizeColor(line.color);
        const width = num(line.thickness);
        if (!pts || !color) {
            warn("a line without points or colour was left out");
            continue;
        }
        // The grid drawing: 1px black lines, and the grey box and grid borders.
        if (color === "#000000" || color === "#555555") continue;
        const kind =
            color === BETWEEN_COLOR || (color === "#aaaaaa" && BETWEEN_TEXT.test(rulesText) && betweenEnds.size > 0)
                ? "between"
                : ((LINE_KINDS[color] ?? ruleKinds.get(hueName(color)) ?? guessed.get(color)?.kind) as
                      LineKind | GuessKind | "between" | undefined);
        let cells: CellId[];
        try {
            cells = expandPolyline(pts, inGrid).map(([r, c]) => cellId(r, c));
        } catch (err) {
            if (!(err instanceof Skip)) throw err;
            warn(`a ${kind} line at ${pts[0].join(",")} was left out: ${err.message}`);
            continue;
        }
        if (cells.length < 2 && !kind) continue; // drawn outside the grid
        if (cells.length < 2) {
            warn(`a ${kind ?? "plain"} line at ${pts[0].join(",")} has fewer than 2 cells in the grids`);
            continue;
        }
        if (!kind) {
            plainLines.push({
                cells,
                color,
                points: pts.length,
                drawn: { pts, w: width === undefined ? 12.8 : width },
            });
            continue;
        }
        if (kind !== "between") modLines.push({ cells });
        if (N % 3 !== 0 && (kind === "entropic" || kind === "modular")) {
            warn(`a ${kind} line is not supported on this grid size, so it was left out`);
            continue;
        }
        const w = width === undefined ? 12.8 : width;
        objects.push({
            kind: "line",
            points: pts.map((p) => ({ x: p[1], y: p[0] })),
            style:
                kind === "between"
                    ? { stroke: "#b9b9e6", strokeWidth: 0.04, z: 1 }
                    : { stroke: color, strokeWidth: w / PX, opacity: 0.85, z: 1 },
        });
        if (kind === "thermo" || kind === "slow") {
            // The bulb end is the start. A line is not always drawn from its bulb. Without a bulb, the stored solution
            // says which way it climbs.
            const climbs = (cs: CellId[]) =>
                cs.every((c, i) => i === 0 || (solution?.[c] ?? 0) >= (solution?.[cs[i - 1]] ?? 0));
            const reversed = [...cells].reverse();
            const first = thermoBulbs.has(cells[0]);
            const last = thermoBulbs.has(cells[cells.length - 1]);
            const ordered =
                last && !first
                    ? reversed
                    : first && !last
                      ? cells
                      : solution && !climbs(cells) && climbs(reversed)
                        ? reversed
                        : cells;
            rule("Thermometer", [
                slowThermo || kind === "slow" ? "increasing" : "strictIncreasing",
                ["cells", ordered],
            ]);
        } else if (kind === "region") regionLines.push(cells);
        else if (kind === "between") betweenLines.push(cells);
        else {
            for (const piece of kind === "doubleArrow" ? splitAtCircles(cells) : [cells])
                for (const r of lineRules(kind, piece, lineContext)) rule(r.name, r.expr);
        }
    }

    const drawPlain = (line: (typeof plainLines)[number]): void => {
        objects.push({
            kind: "line",
            points: line.drawn.pts.map((p) => ({ x: p[1], y: p[0] })),
            style: { stroke: line.color, strokeWidth: line.drawn.w / PX, opacity: 0.85, z: 1 },
        });
    };

    // Rules that the text puts on every line. A line of no known colour carries only these.
    if (solution && modLines.length + plainLines.length > 0) {
        const mods = lineModifiers(
            [...modLines, ...plainLines.map((l) => ({ cells: l.cells, color: hueName(l.color) }))],
            {
                size: N,
                solution,
                rulesText,
            },
        );
        for (const r of mods.rules) rule(r.name, r.expr);
        for (const w of mods.warnings) warn(w);
        for (const line of plainLines) {
            if (!mods.carriesPlainLines)
                warn(
                    `a line of colour ${line.color} (${line.points} points) has no known meaning and was drawn without a rule`,
                );
            drawPlain(line);
        }
    } else
        for (const line of plainLines) {
            warn(
                `a line of colour ${line.color} (${line.points} points) has no known meaning and was drawn without a rule`,
            );
            drawPlain(line);
        }

    if (solution) {
        const every = [...modLines, ...betweenLines.map((cells) => ({ cells })), ...plainLines];
        const counted = delimitedCounting(every, cellDots, { size: N, solution, rulesText });
        for (const r of counted.rules) rule(r.name, r.expr);
        for (const w of counted.warnings) warn(w);
    }

    // Region sum lines.
    for (const cells of regionLines) {
        const { rules: made, segments } = regionSumRules(cells, boxOf, lineContext.seen);
        for (const r of made) rule(r.name, r.expr);
        if (segments < 2) warn(`a region sum line at ${cells[0]} has only one segment`);
    }

    // Between lines: circles mark the ends, and a web of lines is cut at each circle.
    for (const cells of betweenLines) {
        let cur = [cells[0]];
        const segments: CellId[][] = [];
        if (!betweenEnds.has(cells[0])) warn(`a between line at ${cells[0]} does not start at a circle`);
        for (const c of cells.slice(1)) {
            cur.push(c);
            if (betweenEnds.has(c)) {
                segments.push(cur);
                cur = [c];
            }
        }
        if (cur.length > 1) warn(`a between line at ${cells[0]} does not end at a circle`);
        for (const seg of segments) {
            const [a, b] = [seg[0], seg[seg.length - 1]];
            const mids = seg.slice(1, -1);
            if (mids.length === 0) continue;
            const between = (lo: CellId, hi: CellId): Expr => [
                "and",
                ["<", V(lo), V(hi)],
                ...mids.map((m): Expr => ["and", ["<", V(lo), V(m)], ["<", V(m), V(hi)]]),
            ];
            rule("Between line", ["or", between(a, b), between(b, a)]);
        }
    }

    // Givens and the solution.
    const givens: Record<CellId, number> = {};
    list(data.cells).forEach((row, r) =>
        list(row).forEach((cell, c) => {
            if (!isRecord(cell) || Object.keys(cell).length === 0) return;
            const value = num(cell.value);
            if (value !== undefined && Number.isInteger(value) && value >= 1 && value <= N && inGrid(r, c))
                givens[cellId(r, c)] = value;
            if (Object.keys(cell).some((k) => k !== "value" && k !== "given"))
                warn(`cell ${cellId(r, c)} has data that was left out (${Object.keys(cell).join(", ")})`);
        }),
    );
    const title = typeof meta.title === "string" && meta.title.trim() ? meta.title.trim() : "SudokuPad puzzle";
    // The rules text keeps its line breaks (`multiline`). The author is one line.
    const text = (v: unknown, max: number, multiline = false): string | undefined =>
        typeof v === "string" && v.trim()
            ? (multiline ? v : v.replace(/\s*\n\s*/g, " "))
                  .replace(/\r\n?/g, "\n")
                  .replace(/[^\S\n]*\n[^\S\n]*/g, "\n")
                  .replace(/\n{3,}/g, "\n\n")
                  .trim()
                  .slice(0, max)
            : undefined;
    const puzzle: PuzzleDefinition = {
        version: 1,
        metadata: {
            id: slugify(title).slice(0, LIMITS.id),
            title: title.slice(0, LIMITS.title),
            ...(text(meta.author, LIMITS.author) ? { author: text(meta.author, LIMITS.author) } : {}),
            ...(options.sourceId ? { source: `https://sudokupad.app/${options.sourceId}` } : {}),
            ...(text(meta.rules, LIMITS.description, true)
                ? { description: text(meta.rules, LIMITS.description, true) }
                : {}),
            tags: ["sudoku", "variant"],
        },
        geometry,
        domain: { values: Array.from({ length: N }, (_, i) => i + 1) },
        ...(Object.keys(regions).length > 0 || !single ? { regions } : {}),
        ...(Object.keys(givens).length > 0 ? { givens } : {}),
        objects,
        constraints: [...constraints, ...rules],
        ...(solution ? { solution } : {}),
        presentation: { cellSize: 48 },
    };
    return { puzzle, warnings };
};
