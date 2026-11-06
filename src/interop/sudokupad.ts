/**
 * SudokuPad import. SudokuPad stores a puzzle in its own "scl" format: `scl` + an lz-string (base64) payload of JSON.
 * `https://sudokupad.app/api/puzzle/<id>` returns that text for a short id (see the dev proxy in `vite.config.ts`).
 * This adapter is isolated, like the other files in `src/interop`: nothing in `src/runtime` or `src/definitions`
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

import { LIMITS } from "@/runtime/serialization.ts";
import { slugify } from "@/interop/shared.ts";
import type { CellId } from "@/runtime/geometry.ts";
import type { Expr } from "@/runtime/expression.ts";
import type { ConstraintSpec, PuzzleDefinition, VisualObject } from "@/runtime/puzzle.ts";

export interface SudokuPadImport {
    puzzle: PuzzleDefinition;
    warnings: readonly string[];
}

/** An scl payload. lz-string cannot stop early, so the input has a limit. A real large puzzle is 70 KB. */
const SCL_INPUT_CHARS = 150_000;

const GRID = 9;

// --- reading the input -----------------------------------------------------

/** The short id of a sudokupad.app link (or a bare id), or undefined if the text is not one. */
export const extractSudokuPadId = (text: string): string | undefined => {
    const t = text.trim();
    const fromLink = /^(?:https?:\/\/)?(?:www\.)?sudokupad\.app\/([A-Za-z0-9_-]{4,40})(?:[/?#].*)?$/.exec(t);
    const id = fromLink ? fromLink[1] : /^[A-Za-z0-9_-]{4,40}$/.test(t) ? t : undefined;
    return id && !id.startsWith("scl") ? id : undefined;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The JSON of an scl payload: the text `scl...`, a sudokupad.app link with the data in it, or the decoded JSON. */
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
        const parsed: unknown = JSON.parse(json);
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
const BETWEEN_COLOR = "#dadaef";
/** Thick lines are drawn this many times thinner than SudokuPad's pixel width, in cell units. */
const PX = 64;

class Skip extends Error {}

/** The cells that a polyline passes, in order. It steps one cell at a time. Cells outside the grids are skipped. */
const expandPolyline = (pts: readonly Pt[], inGrid: (r: number, c: number) => boolean): Pt[] => {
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

// --- the import ------------------------------------------------------------------

const EMOJI_REGIONS: Readonly<Record<string, string>> = { "🌧": "raincloud", "🏵": "rose", "⚽": "football" };

export const importSudokuPad = (input: unknown, options: { sourceId?: string } = {}): SudokuPadImport | Error => {
    const data = readScl(input);
    if (data instanceof Error) return data;
    const meta = isRecord(data.metadata) ? data.metadata : {};
    const warnings: string[] = [];
    const warn = (msg: string) => {
        if (warnings.length < 40) warnings.push(msg);
        else if (warnings.length === 40) warnings.push("…more warnings left out");
    };

    const cages = list(data.cages);
    const grids = findGrids(cages);
    if (grids instanceof Error) return grids;
    const rowsN = list(data.cells).length;
    const colsN = list(list(data.cells)[0]).length;
    if (grids.length * GRID * GRID > LIMITS.cells) return new Error("too many cells");

    const gridCells = new Set<string>();
    const gridAt = new Map<string, number>();
    grids.forEach((g, gi) => {
        for (let r = 0; r < GRID; r++)
            for (let c = 0; c < GRID; c++) {
                gridCells.add(`${g.row + r},${g.col + c}`);
                gridAt.set(`${g.row + r},${g.col + c}`, gi);
            }
    });
    const inGrid = (r: number, c: number) => gridCells.has(`${r},${c}`);
    const boxOf = (id: CellId): string => {
        const [r, c] = parseCell(id);
        const gi = gridAt.get(`${r},${c}`) ?? -1;
        const g = grids[gi];
        return g ? `${gi}:${Math.floor((r - g.row) / 3)}:${Math.floor((c - g.col) / 3)}` : "none";
    };
    const cellAtPoint = (r: number, c: number): CellId => cellId(Math.floor(r), Math.floor(c));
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

    // Cages: killer cages (hidden "region" and "rowcol" cages are the sudoku rules).
    for (const cage of cages) {
        if (!isRecord(cage) || cage.hidden === true || cage.type !== undefined) continue;
        const pts = points(cage.cells);
        if (!pts || pts.some((p) => !inGrid(p[0], p[1]))) {
            warn("a cage with cells outside the grids was left out");
            continue;
        }
        const cells = pts.map((p) => cellId(p[0], p[1]));
        const sum = cage.value === undefined ? undefined : Number(cage.value);
        if (sum !== undefined && !Number.isInteger(sum)) {
            warn(`cage ${cells[0]}: the sum "${String(cage.value)}" is not a number`);
            constraints.push({ use: "killer", cells });
        } else constraints.push(sum === undefined ? { use: "killer", cells } : { use: "killer", cells, sum });
    }

    // Overlays and underlays.
    const overlays = list(data.overlays).filter(isRecord);
    const underlays = list(data.underlays).filter(isRecord);
    const bulbs = overlays.filter((o) => o.width === 0.82 && o.text == null);
    const quadCircles: { at: Pt; cells: CellId[]; digits: number[] }[] = [];
    const quadDigits: { at: Pt; digit: number }[] = [];
    const betweenEnds = new Set<CellId>();
    for (const o of overlays) {
        const at = points([o.center])?.[0];
        const w = num(o.width);
        if (!at || w === undefined) {
            warn("an overlay without a position was left out");
            continue;
        }
        const text = typeof o.text === "string" || typeof o.text === "number" ? String(o.text) || undefined : undefined;
        const bg = normalizeColor(o.backgroundColor);
        if (w === 0.82 && text === undefined) continue; // an arrow circle, handled with the arrows
        if (w <= 0.1 && text !== undefined && /^[1-9]$/.test(text)) {
            quadDigits.push({ at, digit: Number(text) });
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
        } else if (text === undefined && w < 0.4 && (bg === "#ffffff" || bg === "#000000")) {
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
        } else warn(`an overlay of an unknown kind at ${at.join(",")} (width ${w}) was left out`);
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
    for (const u of underlays) {
        const at = points([u.center])?.[0];
        if (!at) continue;
        const text = typeof u.text === "string" ? u.text.replace(/️/g, "") : undefined;
        if (text !== undefined && text !== "") {
            const name = EMOJI_REGIONS[text];
            if (!name || !inGrid(Math.floor(at[0]), Math.floor(at[1]))) {
                warn(`an underlay symbol "${text}" at ${at.join(",")} was left out`);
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
        } else if (normalizeColor(u.backgroundColor) === "#cccccc" && u.width === 0.8) {
            objects.push({
                kind: "circle",
                at: cellAtPoint(at[0], at[1]),
                r: 0.4,
                style: { fill: "#cccccc", stroke: "#cccccc", z: 1 },
            });
        } else if (u.width !== 0.9 || normalizeColor(u.backgroundColor) !== "#ffffff") {
            warn(`an underlay of an unknown kind at ${at.join(",")} was left out`);
        } // else: white shading behind a symbol, no meaning
    }
    const regions: Record<string, CellId[]> = {};
    for (const [name, cells] of [...regionCells].sort(([a], [b]) => a.localeCompare(b))) {
        regions[name] = cells;
        if (cells.length !== GRID) warn(`the "${name}" region has ${cells.length} cells, not ${GRID}`);
    }
    constraints.unshift({ use: "sudoku", extraRegions: Object.keys(regions) });

    // Arrows: the circle at the start of the shaft is the bulb.
    for (const a of list(data.arrows).filter(isRecord)) {
        const pts = points(a.wayPoints);
        if (!pts || pts.length < 2) {
            warn("an arrow without a shaft was left out");
            continue;
        }
        let best: Pt | undefined;
        let bestD = Infinity;
        for (const b of bulbs) {
            const c = points([b.center])?.[0];
            if (!c) continue;
            const d = Math.hypot(c[0] - pts[0][0], c[1] - pts[0][1]);
            if (d < bestD) [best, bestD] = [c, d];
        }
        if (!best || bestD > 0.6) {
            warn(`an arrow at ${pts[0].join(",")} has no circle`);
            continue;
        }
        try {
            const cells = expandPolyline([best, ...pts.slice(1)], inGrid).slice(1);
            if (cells.length === 0) throw new Skip("no cells");
            const bulb = cellAtPoint(best[0], best[1]);
            const shaft = cells.map(([r, c]) => cellId(r, c));
            rule("Arrow", ["==", SUM(shaft), V(bulb)]);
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

    // Lines.
    const seenPair = new Set<string>();
    const seenTriple = new Set<string>();
    const seenSeg = new Set<string>();
    const regionLines: CellId[][] = [];
    const betweenLines: CellId[][] = [];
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
        const kind = color === BETWEEN_COLOR ? "between" : LINE_KINDS[color];
        if (!kind) {
            warn(`a line of colour ${color} (${pts.length} points) has no known meaning and was left out`);
            continue;
        }
        let cells: CellId[];
        try {
            cells = expandPolyline(pts, inGrid).map(([r, c]) => cellId(r, c));
        } catch (err) {
            if (!(err instanceof Skip)) throw err;
            warn(`a ${kind} line at ${pts[0].join(",")} was left out: ${err.message}`);
            continue;
        }
        if (cells.length < 2) {
            warn(`a ${kind} line at ${pts[0].join(",")} has fewer than 2 cells in the grids`);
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
        if (kind === "thermo") rule("Thermometer", ["strictIncreasing", ["cells", cells]]);
        else if (kind === "region") regionLines.push(cells);
        else if (kind === "between") betweenLines.push(cells);
        else if (kind === "renban") {
            rule("Renban line", ["allDifferent", ["cells", cells]]);
            for (let i = 0; i < cells.length; i++)
                for (let j = i + 1; j < cells.length; j++)
                    rule("Renban line", [
                        "and",
                        ["<=", ["-", V(cells[i]), V(cells[j])], cells.length - 1],
                        ["<=", ["-", V(cells[j]), V(cells[i])], cells.length - 1],
                    ]);
        } else if (kind === "whisper" || kind === "parity") {
            for (let i = 1; i < cells.length; i++) {
                const [a, b] = [cells[i - 1], cells[i]];
                const key = [a, b].sort().join("|");
                if (seenPair.has(`${kind}:${key}`)) continue;
                seenPair.add(`${kind}:${key}`);
                if (kind === "whisper")
                    rule("German whispers", ["or", [">=", ["-", V(a), V(b)], 5], [">=", ["-", V(b), V(a)], 5]]);
                else
                    rule("Parity line", [
                        "==",
                        COUNT([a, b], ["or", ...[1, 3, 5, 7, 9].map((d): Expr => ["==", "$", d])]),
                        1,
                    ]);
            }
        } else if (kind === "entropic") {
            for (let i = 2; i < cells.length; i++) {
                const t = [cells[i - 2], cells[i - 1], cells[i]];
                const key = [...t].sort().join("|");
                if (seenTriple.has(key)) continue;
                seenTriple.add(key);
                rule("Entropic line", [
                    "and",
                    ["==", COUNT(t, ["<=", "$", 3]), 1],
                    ["==", COUNT(t, ["and", [">=", "$", 4], ["<=", "$", 6]]), 1],
                    ["==", COUNT(t, [">=", "$", 7]), 1],
                ]);
            }
        }
    }

    // Region sum lines: box borders cut the line. The pieces inside one box are one segment, and a cell that
    // the line crosses twice counts once. (A loop that comes back onto itself then has one piece, not two.)
    for (const cells of regionLines) {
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
        for (const seg of all.slice(1)) {
            const key = `${all[0].join(",")}|${seg.join(",")}`;
            if (seenSeg.has(key)) continue;
            seenSeg.add(key);
            rule("Region sum line", ["==", SUM(all[0]), SUM(seg)]);
        }
        if (all.length < 2) warn(`a region sum line at ${cells[0]} has only one segment`);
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
            if (value !== undefined && Number.isInteger(value) && value >= 1 && value <= 9 && inGrid(r, c))
                givens[cellId(r, c)] = value;
            if (Object.keys(cell).some((k) => k !== "value" && k !== "given"))
                warn(`cell ${cellId(r, c)} has data that was left out (${Object.keys(cell).join(", ")})`);
        }),
    );
    let solution: Record<CellId, number> | undefined;
    if (typeof meta.solution === "string") {
        if (meta.solution.length === rowsN * colsN) {
            solution = {};
            for (let r = 0; r < rowsN; r++)
                for (let c = 0; c < colsN; c++) {
                    const ch = meta.solution[r * colsN + c];
                    if (inGrid(r, c) && /[1-9]/.test(ch)) solution[cellId(r, c)] = Number(ch);
                }
            if (Object.keys(solution).length !== gridCells.size) {
                warn("the solution does not fill every cell, so it was left out");
                solution = undefined;
            }
        } else warn("the solution string does not match the size of the board, so it was left out");
    }

    const title = typeof meta.title === "string" && meta.title.trim() ? meta.title.trim() : "SudokuPad puzzle";
    const text = (v: unknown, max: number): string | undefined =>
        typeof v === "string" && v.trim()
            ? v
                  .replace(/\s*\n\s*/g, " ")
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
            ...(text(meta.rules, LIMITS.description) ? { description: text(meta.rules, LIMITS.description) } : {}),
            tags: ["sudoku", "variant"],
        },
        geometry: {
            type: "composite",
            grids: grids.map((g) => ({ id: g.id, row: g.row, col: g.col, width: GRID, height: GRID })),
        },
        domain: { values: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
        regions,
        ...(Object.keys(givens).length > 0 ? { givens } : {}),
        objects,
        constraints: [...constraints, ...rules],
        ...(solution ? { solution } : {}),
        presentation: { cellSize: 48 },
    };
    return { puzzle, warnings };
};
