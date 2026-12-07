/** The propagator for a skyscraper clue. */

import { type CellId } from "@/engine/runtime/geometry.ts";
import { narrow, type Run } from "@/engine/runtime/solver_run.ts";
import type { Skyscraper } from "@/engine/runtime/solver_parse.ts";

/** The most positions that a skyscraper search visits in one run. */
const MAX_SKYSCRAPER_NODES = 30000;

/**
 * A skyscraper clue: tries the digits that the cells of the line can still take, one cell at a time from the clue,
 * and keeps the values (of the cells, and of the clue) that some line with that many visible cells can use.
 */
export const runSkyscraper = (run: Run, sky: Skyscraper): boolean => {
    const domain = (cell: CellId): readonly number[] | undefined => {
        const fixed = run.board.get(cell);
        return fixed !== undefined ? [fixed] : run.domains.get(cell);
    };
    const options = sky.line.map(domain);
    if (options.some((o) => o === undefined)) return true;
    const clueOptions = typeof sky.clue === "number" ? [sky.clue] : domain(sky.clue);
    if (!clueOptions) return true;
    const n = sky.line.length;
    const wanted = new Set(clueOptions);
    const lo = Math.min(...clueOptions);
    const hi = Math.max(...clueOptions);
    const cellSupport = sky.line.map(() => new Set<number>());
    const clueSupport = new Set<number>();
    const chosen: number[] = new Array<number>(n);
    let nodes = 0;
    let aborted = false;
    const walk = (i: number, tallest: number, seen: number): void => {
        if (aborted) return;
        if (++nodes > MAX_SKYSCRAPER_NODES) {
            aborted = true;
            return;
        }
        if (seen > hi || seen + (n - i) < lo) return;
        if (i === n) {
            if (!wanted.has(seen)) return;
            clueSupport.add(seen);
            chosen.forEach((v, k) => cellSupport[k].add(v));
            return;
        }
        for (const v of options[i] as readonly number[]) {
            if (sky.distinct && chosen.slice(0, i).includes(v)) continue;
            chosen[i] = v;
            walk(i + 1, Math.max(tallest, v), v > tallest ? seen + 1 : seen);
        }
    };
    walk(0, -Infinity, 0);
    if (aborted) return true;
    for (let k = 0; k < n; k++) {
        if (run.board.has(sky.line[k])) {
            if (!cellSupport[k].has(run.board.get(sky.line[k]) as number)) return false;
            continue;
        }
        const current = run.domains.get(sky.line[k]) as readonly number[];
        if (
            !narrow(
                run,
                sky.line[k],
                current.filter((v) => cellSupport[k].has(v)),
            )
        )
            return false;
    }
    if (typeof sky.clue === "string" && !run.board.has(sky.clue)) {
        const current = run.domains.get(sky.clue) as readonly number[];
        if (
            !narrow(
                run,
                sky.clue,
                current.filter((v) => clueSupport.has(v)),
            )
        )
            return false;
    } else if (clueSupport.size === 0) return false;
    return true;
};
