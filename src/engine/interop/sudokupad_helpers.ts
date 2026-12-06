import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

export interface SudokuPadImport {
    puzzle: PuzzleDefinition;
    warnings: readonly string[];
}

// --- small helpers ----------------------------------------------------------

export type Pt = readonly [number, number]; // [row, col]

export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export const cellId = (r: number, c: number): CellId => `r${r + 1}c${c + 1}`;
export const parseCell = (id: CellId): Pt => {
    const m = /^r(\d+)c(\d+)$/.exec(id) as RegExpExecArray;
    return [Number(m[1]) - 1, Number(m[2]) - 1];
};

export const points = (v: unknown): Pt[] | undefined => {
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
export const normalizeColor = (raw: unknown): string | undefined => {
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

export const sgn = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);
export const near = (a: number, b: number, eps = 0.01): boolean => Math.abs(a - b) < eps;

export const V = (c: CellId): Expr => ["value", c];
export const SUM = (cells: readonly CellId[]): Expr => ["sum", ["cells", [...cells]]];
export const COUNT = (cells: readonly CellId[], pred: Expr): Expr => ["count", ["cells", [...cells]], pred];

/**
 * Cages of one shape (cut and moved, not turned) hold the same digits in the same places. The pairs of cells that must
 * be equal, or undefined when the stored solution does not fit that.
 */
export const cloneRules = (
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

export const EMOJI_REGIONS: Readonly<Record<string, string>> = { "🌧": "raincloud", "🏵": "rose", "⚽": "football" };

export const GRID = 9;
