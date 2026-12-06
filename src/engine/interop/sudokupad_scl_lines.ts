import { type GuessKind } from "@/engine/interop/sudokupad_guess.ts";
import { delimitedCounting, hueName, lineModifiers } from "@/engine/interop/sudokupad_linemods.ts";
import { lineRules, regionSumRules } from "@/engine/interop/sudokupad_linerules.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { isRecord } from "./sudokupad_read.ts";
import { list, num, cellId, points, normalizeColor, V } from "./sudokupad_helpers.ts";
import {
    LINE_KINDS,
    BETWEEN_TEXT,
    BETWEEN_COLOR,
    type LineKind,
    PX,
    expandPolyline,
    Skip,
} from "./sudokupad_linegeom.ts";
import type { Ctx16, Ctx17 } from "./sudokupad_scl_context.ts";

/** Stage 14 of the SCL import. */
export const readLines = (c: Ctx16) => {
    const {
        data,
        warn,
        N,
        rulesText,
        ruleKinds,
        slowThermo,
        inGrid,
        objects,
        rule,
        betweenEnds,
        thermoBulbs,
        solution,
        lineContext,
        regionLines,
        betweenLines,
        guessed,
        splitAtCircles,
        modLines,
        plainLines,
    } = c;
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
    return { drawPlain };
};

/** Stage 15 of the SCL import. */
export const readLineRules = (c: Ctx17) => {
    const {
        data,
        meta,
        warn,
        N,
        rulesText,
        inGrid,
        boxOf,
        rule,
        cellDots,
        betweenEnds,
        solution,
        lineContext,
        regionLines,
        betweenLines,
        modLines,
        plainLines,
        drawPlain,
    } = c;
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
    return { givens, title, text };
};
