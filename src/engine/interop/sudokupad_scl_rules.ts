import { outsideRules, type OutsideClue } from "@/engine/interop/sudokupad_outside.ts";
import { dotRules, type CornerDot } from "@/engine/interop/sudokupad_dots.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { Expr } from "@/engine/runtime/expression.ts";
import { type Pt, cellId, parseCell, V, SUM, COUNT } from "./sudokupad_helpers.ts";
import type { Ctx12, Ctx13 } from "./sudokupad_scl_context.ts";

/** Stage 11 of the SCL import. */
export const readHotCages = (c: Ctx12) => {
    const {
        warn,
        single,
        boxGroups,
        canvasOffset,
        boxIndex,
        rulesText,
        inGrid,
        constraints,
        objects,
        rule,
        questionCages,
        hotCages,
        intersections,
        solution,
    } = c;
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
    return {};
};

/** Stage 12 of the SCL import. */
export const readDots = (c: Ctx13) => {
    const {
        warn,
        single,
        N,
        canvasOffset,
        rulesText,
        ringCells,
        inGrid,
        constraints,
        objects,
        rule,
        plainCircles,
        edgeClues,
        outsideArrows,
        usedArrows,
        sumDots,
        thermoBulbs,
        solution,
    } = c;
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
    return { multiple };
};
