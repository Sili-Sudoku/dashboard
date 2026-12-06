import { useEffect, useMemo, useState } from "react";

import { solve } from "@/engine/runtime/solver.ts";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";

/** A shared or imported puzzle may carry no solution, and Check needs one. Look for it here, and use it only
 *  when it is the single solution, as "correct" would mean nothing otherwise. */
export function useFoundSolution(resolved: CompiledPuzzle | undefined): CompiledPuzzle | undefined {
    const [found, setFound] = useState<{ source: CompiledPuzzle; solution: NonNullable<CompiledPuzzle["solution"]> }>();
    const unsolved = resolved && !resolved.solution ? resolved : undefined;
    useEffect(() => {
        if (!unsolved) return;
        let stale = false;
        void solve(unsolved).then((r) => {
            if (!stale && r.status === "unique" && r.solution) setFound({ source: unsolved, solution: r.solution });
        });
        return () => {
            stale = true;
        };
    }, [unsolved]);
    return useMemo(
        () => (found && found.source === resolved ? { ...found.source, solution: found.solution } : resolved),
        [found, resolved],
    );
}
