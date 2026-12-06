import { guessLineKind, type GuessKind } from "@/engine/interop/sudokupad_guess.ts";
import { hueName, type ModLine } from "@/engine/interop/sudokupad_linemods.ts";
import { lineRules, type LineContext } from "@/engine/interop/sudokupad_linerules.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { isRecord } from "./sudokupad_read.ts";
import { type Pt, list, cellId, points, normalizeColor, SUM } from "./sudokupad_helpers.ts";
import { LINE_KINDS, BETWEEN_TEXT, DOUBLE_ARROW, BETWEEN_COLOR, expandPolyline } from "./sudokupad_linegeom.ts";
import type { Ctx14, Ctx15 } from "./sudokupad_scl_context.ts";

/** Stage 13 of the SCL import. */
export const readOutsideArrows = (c: Ctx14) => {
    const {
        warn,
        single,
        N,
        canvasOffset,
        inGrid,
        rule,
        outsideArrows,
        usedArrows,
        pendingArrows,
        solution,
        multiple,
    } = c;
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

    return {};
};

/** Stage 13b of the SCL import: lines that need the outside clues. */
export const readOutsideLines = (c: Ctx15) => {
    const {
        data,
        warn,
        N,
        rulesText,
        ruleKinds,
        closeWhisperMax,
        whisperMin,
        inGrid,
        boxOf,
        rule,
        lineCircles,
        betweenEnds,
        thermoBulbs,
        arrowLines,
        solution,
    } = c;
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
    return { lineContext, regionLines, betweenLines, guessed, splitAtCircles, modLines, plainLines };
};
