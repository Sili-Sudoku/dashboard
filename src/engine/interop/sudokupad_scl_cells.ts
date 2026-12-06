import { guessMarks, type Mark, type MarkKind } from "@/engine/interop/sudokupad_marks.ts";
import { globalRules } from "@/engine/interop/sudokupad_global.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { cellId, parseCell, V, cloneRules } from "./sudokupad_helpers.ts";
import type { Ctx6, Ctx8 } from "./sudokupad_scl_context.ts";

/** Stage 8 of the SCL import. */
export const readSolution = (c: Ctx6) => {
    const {
        meta,
        warn,
        single,
        N,
        canvasOffset,
        rowsN,
        colsN,
        rulesText,
        gridCells,
        inGrid,
        constraints,
        objects,
        rule,
        symbolMarks,
        tintMarks,
        regularBox,
    } = c;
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
    return { solution };
};

/** Stage 10 of the SCL import. */
export const readCellArrows = (c: Ctx8) => {
    const {
        warn,
        single,
        N,
        canvasOffset,
        rulesText,
        gridCells,
        inGrid,
        objects,
        rule,
        plainCages,
        regularBox,
        cellArrows,
        solution,
    } = c;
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
    return {};
};
