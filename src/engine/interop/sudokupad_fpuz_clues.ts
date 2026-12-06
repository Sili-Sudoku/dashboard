/** The clue sections of the extra f-puzzles rules. Each one reads one kind of clue. */

import { cageRulesFor, sayCounts } from "@/engine/interop/sudokupad_cages.ts";
import { guessLineKind } from "@/engine/interop/sudokupad_guess.ts";
import { hueName, lineModifiers, type ModLine } from "@/engine/interop/sudokupad_linemods.ts";
import {
    lineRules,
    regionSumRules,
    type LineContext,
    type LineRuleKind,
} from "@/engine/interop/sudokupad_linerules.ts";
import { outsideRules, type OutsideClue } from "@/engine/interop/sudokupad_outside.ts";
import { toProjectCell } from "@/engine/interop/fpuzzles_format.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { ConstraintSpec, VisualObject } from "@/engine/runtime/puzzle.ts";
import { COLORS, DRAWN_FOR, items, linesOf, joinPieces, type Raw } from "@/engine/interop/sudokupad_fpuz_read.ts";

export type FpuzOptions = {
    size: number;
    solution?: Readonly<Record<CellId, number>>;
    rulesText: string;
    boxOf: (cell: CellId) => string;
    /** Cells that hold a drawn thermometer bulb or other circle, for a guess about the direction. */
    bulbs?: ReadonlySet<CellId>;
};

/** What the clue sections add to. `rule` adds a named rule. `draw` adds a coloured line to the board. */
export type FpuzOut = {
    rules: ConstraintSpec[];
    objects: VisualObject[];
    warnings: string[];
    rule: (name: string, expr: Expr) => void;
    draw: (cells: readonly CellId[], color: string) => void;
};

/** Lines whose key says what they are. */
export const readKnownLines = (src: Raw, opts: FpuzOptions, out: FpuzOut, context: LineContext): void => {
    const { rule, draw, warnings } = out;
    const known: [string, LineRuleKind | "region"][] = [
        ["renban", "renban"],
        ["whispers", "whisper"],
        ["nabner", "nabner"],
        ["regionsumline", "region"],
    ];
    for (const [key, kind] of known) {
        for (const clue of items(src[key])) {
            for (const cells of linesOf(clue)) {
                if (cells.length < 2) continue;
                draw(cells, COLORS[key]);
                if (kind === "region") {
                    const { rules: made, segments } = regionSumRules(cells, opts.boxOf, context.seen);
                    for (const r of made) rule(r.name, r.expr);
                    if (segments < 2) warnings.push(`a region sum line at ${cells[0]} has only one segment`);
                } else for (const r of lineRules(kind, cells, context)) rule(r.name, r.expr);
            }
        }
    }
};

/** Plain coloured lines. The stored solution decides what each colour means. */
export const readColoredLines = (src: Raw, opts: FpuzOptions, out: FpuzOut, context: LineContext): void => {
    const { size, solution, rulesText } = opts;
    const { rule, draw, warnings } = out;
    // Plain coloured lines. One that was drawn for a rule above says nothing new. The others have a meaning that
    // only the rules text gives, so the stored solution decides, one colour at a time.
    const byColor = new Map<string, CellId[][]>();
    for (const clue of items(src.line)) {
        const from = typeof clue.fromConstraint === "string" ? clue.fromConstraint : "";
        const key = DRAWN_FOR.find(([re]) => re.test(from))?.[1];
        if (key !== undefined && items(src[key]).length > 0) continue;
        const color = typeof clue.outlineC === "string" ? clue.outlineC.toLowerCase() : "#888888";
        const group = byColor.get(color) ?? [];
        group.push(...linesOf(clue).filter((l) => l.length >= 2));
        byColor.set(color, group);
    }
    // Antagonist lines are told apart by colour alone: the text, not the stored solution, says what they are.
    const colored: ModLine[] = [];
    for (const [color, pieces] of byColor) {
        const lines = joinPieces(pieces);
        if (lines.length === 0) continue;
        if (/antagonist|index lines?/i.test(rulesText)) {
            for (const cells of lines) {
                draw(cells, color);
                colored.push({ cells, color: hueName(color) });
            }
            continue;
        }
        const guess = solution
            ? guessLineKind(
                  lines.map((cells) => ({ cells })),
                  {
                      size,
                      closeMax: context.closeMax,
                      solution,
                      whisperMin: context.whisperMin,
                      boxOf: opts.boxOf,
                      bulbs: opts.bulbs ?? new Set(),
                      rulesText,
                  },
              )
            : undefined;
        if (!guess) {
            warnings.push(
                `${lines.length} line(s) of colour ${color} were left out: no rule that the importer knows fits`,
            );
            continue;
        }
        const also = guess.alsoFits.length > 0 ? ` (it also fits: ${guess.alsoFits.join(", ")})` : "";
        warnings.push(
            `${lines.length} line(s) of colour ${color} were read as "${guess.kind}" because the stored solution fits it${also}`,
        );
        for (const cells of lines) {
            draw(cells, color);
            if (guess.kind === "thermo" || guess.kind === "slow") {
                const climbs = (cs: CellId[]) =>
                    cs.every((c, i) => i === 0 || (solution?.[c] ?? 0) >= (solution?.[cs[i - 1]] ?? 0));
                const ordered = climbs(cells) ? cells : [...cells].reverse();
                rule("Thermometer", [guess.kind === "slow" ? "increasing" : "strictIncreasing", ["cells", ordered]]);
            } else if (guess.kind === "region") {
                const { rules: made } = regionSumRules(cells, opts.boxOf, context.seen);
                for (const r of made) rule(r.name, r.expr);
            } else for (const r of lineRules(guess.kind, cells, context)) rule(r.name, r.expr);
        }
    }

    if (colored.length > 0) {
        const mods = solution ? lineModifiers(colored, { size, solution, rulesText }) : undefined;
        for (const r of mods?.rules ?? []) rule(r.name, r.expr);
        warnings.push(...(mods?.warnings ?? ["the lines were left out: the puzzle has no stored solution"]));
    }
};

/** Cages that carry a number or a message. */
export const readLabelledCages = (src: Raw, opts: FpuzOptions, out: FpuzOut): void => {
    const { solution, rulesText } = opts;
    const { rule, objects, warnings } = out;
    // Cages that carry a number or a message. A message ("msgcorrect: ...") is for the player, not a rule.
    const labelled: { cells: CellId[]; label: string }[] = [];
    for (const clue of items(src.cage)) {
        const label = typeof clue.value === "string" || typeof clue.value === "number" ? String(clue.value) : "";
        const cells = (Array.isArray(clue.cells) ? clue.cells : []).map((c) =>
            typeof c === "string" ? toProjectCell(c) : undefined,
        );
        if (!/^\d+$/.test(label) || !cells.every((c): c is CellId => c !== undefined)) continue;
        labelled.push({ cells, label });
    }
    if (labelled.length > 0) {
        const digits = solution
            ? labelled.map((c) => ({ ...c, digits: c.cells.map((id) => solution[id]) }))
            : undefined;
        const found = digits?.every((c) => c.digits.every((d) => d !== undefined))
            ? cageRulesFor(digits, /repeat/i.test(rulesText), /\bzones?\b/i.test(rulesText))
            : [];
        if (found.length === 0)
            warnings.push(
                `${labelled.length} cage(s) were left out: no rule that the importer knows fits their numbers`,
            );
        else {
            warnings.push(
                `${labelled.length} cage(s) were read with the rules: ${found.join(", ")} (the stored solution fits them)`,
            );
            for (const { cells, label } of labelled) {
                objects.push({
                    kind: "cage",
                    cells,
                    label,
                    style: { stroke: "var(--cage)", strokeWidth: 0.02, dashed: true, z: 2 },
                });
                if (found.includes("sum")) rule("Cage sum", ["==", ["sum", ["cells", cells]], Number(label)]);
                if (found.includes("distinct")) rule("Cage distinct", ["allDifferent", ["cells", cells]]);
                if (found.includes("zone"))
                    for (const ch of new Set(label))
                        rule("Zone", ["!=", ["count", ["cells", cells], ["==", "$", Number(ch)]], 0]);
                if (found.includes("say"))
                    for (const [digit, count] of sayCounts(label))
                        rule("Look and say", ["==", ["count", ["cells", cells], ["==", "$", digit]], count]);
            }
        }
    }
};

/** Digits written on a corner of four cells. */
export const readAntiQuadruples = (src: Raw, opts: FpuzOptions, out: FpuzOut): void => {
    const { size, solution } = opts;
    const { rule, warnings } = out;
    // Digits written on a corner of four cells. Where the stored solution never puts those digits in the four cells,
    // they are "anti-quadruples": the digits are banned there.
    const corners: { cells: CellId[]; digits: number[] }[] = [];
    for (const clue of items(src.text)) {
        const value = typeof clue.value === "string" ? clue.value : "";
        const cells = (Array.isArray(clue.cells) ? clue.cells : []).map((c) =>
            typeof c === "string" ? toProjectCell(c) : undefined,
        );
        if (cells.length !== 4 || !cells.every((c): c is CellId => c !== undefined)) continue;
        if (!/^[1-9]+$/.test(value) || [...value].some((d) => Number(d) > size)) continue;
        corners.push({ cells, digits: [...value].map(Number) });
    }
    if (corners.length > 0 && solution) {
        const fits = corners.every((q) => q.cells.every((c) => !q.digits.includes(solution[c])));
        if (fits) {
            warnings.push(
                `${corners.length} corner texts were read as "anti-quadruples" because the stored solution fits`,
            );
            for (const { cells, digits } of corners)
                for (const d of digits) rule("Anti-quadruple", ["==", ["count", ["cells", cells], ["==", "$", d]], 0]);
        }
    }
};

/** Numbers written outside the grid, next to a row or a column. */
export const readOutsideNumbers = (src: Raw, opts: FpuzOptions, out: FpuzOut): void => {
    const { size, solution, rulesText } = opts;
    const { rule, warnings } = out;
    // Numbers written outside the grid, next to a row or a column: skyscrapers, X-sums and the like.
    const span = Array.from({ length: size }, (_, k) => k + 1);
    const edge: OutsideClue[] = [];
    for (const clue of items(src.text)) {
        const cells = Array.isArray(clue.cells) ? clue.cells : [];
        const m = cells.length === 1 && typeof cells[0] === "string" ? /^R(\d+)C(\d+)$/.exec(cells[0]) : null;
        const value = typeof clue.value === "string" && /^\d{1,3}$/.test(clue.value) ? Number(clue.value) : undefined;
        if (!m || value === undefined) continue;
        const [r, c] = [Number(m[1]), Number(m[2])];
        const inside = (k: number) => k >= 1 && k <= size;
        const at = (row: number, col: number): CellId => `r${row}c${col}`;
        if (r === 0 && inside(c)) edge.push({ value, side: "top", line: span.map((k) => at(k, c)) });
        else if (r === size + 1 && inside(c))
            edge.push({ value, side: "bottom", line: [...span].reverse().map((k) => at(k, c)) });
        else if (c === 0 && inside(r)) edge.push({ value, side: "left", line: span.map((k) => at(r, k)) });
        else if (c === size + 1 && inside(r))
            edge.push({ value, side: "right", line: [...span].reverse().map((k) => at(r, k)) });
    }
    if (edge.length > 0) {
        if (!solution)
            warnings.push(
                `${edge.length} numbers outside the grid were left out: there is no stored solution to read them by`,
            );
        else {
            const made = outsideRules(edge, solution, size, rulesText);
            warnings.push(...made.warnings);
            for (const r of made.rules) rule(r.name, r.expr);
        }
    }
};
