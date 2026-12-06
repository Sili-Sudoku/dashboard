import { guessMarks, type Mark, type MarkKind } from "@/engine/interop/sudokupad_marks.ts";
import { globalRules } from "@/engine/interop/sudokupad_global.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { cellId, parseCell, V } from "./sudokupad_helpers.ts";
import type { Ctx9 } from "./sudokupad_scl_context.ts";

/** Stage 8b of the SCL import: letters and tinted cells, and rules over the whole grid. */
export const readMarks = (c: Ctx9) => {
    const {
        warn,
        single,
        N,
        canvasOffset,
        rulesText,
        inGrid,
        constraints,
        objects,
        rule,
        symbolMarks,
        tintMarks,
        regularBox,
        solution,
    } = c;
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
    return {};
};
