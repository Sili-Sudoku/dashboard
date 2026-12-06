/**
 * The clue types that the f-puzzles importer does not know, which SudokuPad puzzles in the f-puzzles format use:
 * renban, whispers, region sum lines, nabner lines, plain coloured lines (the rule is in the rules text, so the
 * stored solution decides), and labelled cages.
 */

import type { Expr } from "@/engine/runtime/expression.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { ConstraintSpec, VisualObject } from "@/engine/runtime/puzzle.ts";
import type { LineContext } from "@/engine/interop/sudokupad_linerules.ts";
import type { Raw } from "@/engine/interop/sudokupad_fpuz_read.ts";
import {
    readKnownLines,
    readColoredLines,
    readLabelledCages,
    readAntiQuadruples,
    readOutsideNumbers,
    type FpuzOptions,
    type FpuzOut,
} from "@/engine/interop/sudokupad_fpuz_clues.ts";

export { READ_KEYS, joinPieces } from "@/engine/interop/sudokupad_fpuz_read.ts";
export type { FpuzOptions };

export const extraFpuzRules = (
    src: Raw,
    opts: FpuzOptions,
): { rules: ConstraintSpec[]; objects: VisualObject[]; warnings: string[] } => {
    const { size, rulesText } = opts;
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

    const out: FpuzOut = { rules, objects, warnings, rule, draw };
    readKnownLines(src, opts, out, context);
    readColoredLines(src, opts, out, context);
    readLabelledCages(src, opts, out);
    readAntiQuadruples(src, opts, out);
    readOutsideNumbers(src, opts, out);
    return { rules, objects, warnings };
};
