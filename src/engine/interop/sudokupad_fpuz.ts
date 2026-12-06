/**
 * The clue types that the f-puzzles importer does not know, which SudokuPad puzzles in the f-puzzles format use:
 * renban, whispers, region sum lines, nabner lines, plain coloured lines (the rule is in the rules text, so the
 * stored solution decides), and labelled cages.
 */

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

/** Keys that only decorate the board, or the player's tools. They have no rule. */
const COSMETIC = new Set(["rectangle", "text", "successMessage", "disabledlogic", "truecandidatesoptions"]);

/** The keys this file reads. The caller drops the "not supported" warning for them. */
export const READ_KEYS = new Set(["renban", "whispers", "regionsumline", "nabner", "line", "cage", ...COSMETIC]);

/** The key that already carries the meaning of a `line` that an f-puzzles export drew for it. */
const DRAWN_FOR: readonly [RegExp, string][] = [
    [/renban/i, "renban"],
    [/whisper/i, "whispers"],
    [/region/i, "regionsumline"],
    [/nabner/i, "nabner"],
    [/thermo/i, "thermometer"],
    [/palindrome/i, "palindrome"],
    [/between/i, "betweenline"],
    [/arrow/i, "arrow"],
];

const COLORS: Readonly<Record<string, string>> = {
    renban: "#f067f0",
    whispers: "#67f067",
    regionsumline: "#2ecbff",
    nabner: "#ffd75a",
};

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const items = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []);

const linesOf = (clue: Raw): CellId[][] => {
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

export type FpuzOptions = {
    size: number;
    solution?: Readonly<Record<CellId, number>>;
    rulesText: string;
    boxOf: (cell: CellId) => string;
    /** Cells that hold a drawn thermometer bulb or other circle, for a guess about the direction. */
    bulbs?: ReadonlySet<CellId>;
};

export const extraFpuzRules = (
    src: Raw,
    opts: FpuzOptions,
): { rules: ConstraintSpec[]; objects: VisualObject[]; warnings: string[] } => {
    const { size, solution, rulesText } = opts;
    const rules: ConstraintSpec[] = [];
    const objects: VisualObject[] = [];
    const warnings: string[] = [];
    const statedWhisper = /difference of at least (\d+)/i.exec(rulesText);
    const closeStated = /difference of at most (\d+)/i.exec(rulesText);
    const context: LineContext = {
        size,
        whisperMin: statedWhisper ? Number(statedWhisper[1]) : Math.ceil(size / 2),
        closeMax: closeStated ? Number(closeStated[1]) : undefined,
        seen: new Set(),
    };
    const rule = (name: string, expr: Expr) => rules.push({ rule: expr, name });
    const draw = (cells: readonly CellId[], color: string) => {
        objects.push({
            kind: "line",
            points: cells.map((c) => {
                const m = /^r(\d+)c(\d+)$/.exec(c) as RegExpExecArray;
                return { x: Number(m[2]) - 0.5, y: Number(m[1]) - 0.5 };
            }),
            style: { stroke: color, strokeWidth: 0.3, opacity: 0.85, z: 1 },
        });
    };

    // Lines whose key says what they are.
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
    return { rules, objects, warnings };
};
