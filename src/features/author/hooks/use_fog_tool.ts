import { useState } from "react";

import { toast } from "@/components/ui/toast/toast.ts";
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { solve } from "@/engine/runtime/solver.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { definitions } from "@/engine/definitions/index.ts";

import { withoutFog } from "./visual_builder_edits.ts";
import { FOG_TOOL, type FogControls } from "./visual_builder_types.ts";

interface Input {
    def: PuzzleDefinition | undefined;
    onChange: (next: PuzzleDefinition) => void;
    tools: readonly string[];
    /** Whether the fog tool was picked. The parent owns it, because the other tools end it. */
    placing: boolean;
    setPlacing: (placing: boolean) => void;
    /** Leaves the other two tools when the fog tool starts. */
    stopOtherTools: () => void;
}

/** Fog: when the author picks the tool, a drag on the board hides cells (or reveals them).
 *  It does not fill the fields of a constraint. Like all tools, it counts only while
 *  it is in the toolbox or the puzzle has fog. */
export function useFogTool({ def, onChange, tools, placing, setPlacing, stopOtherTools }: Input) {
    const [reveal, setReveal] = useState(false);
    const active = placing && (tools.includes(FOG_TOOL) || !!def?.fog);
    const setFog = (hidden: readonly CellId[]) => {
        if (!def) return;
        onChange(hidden.length > 0 ? { ...def, fog: { hidden } } : withoutFog(def));
    };
    const [finding, setFinding] = useState(false);
    const findSolution = async () => {
        if (!def || finding) return;
        const compiled = compilePuzzle(def, definitions, { validateSolution: false });
        if (compiled instanceof Error) {
            toast(compiled.message, { kind: "error", key: "fog-solution" });
            return;
        }
        setFinding(true);
        const found = await solve(compiled);
        setFinding(false);
        if (!found.solution) {
            toast(
                found.status === "none" ? "No solution. The givens conflict." : "The search for a solution timed out.",
                { kind: "error", key: "fog-solution" },
            );
            return;
        }
        onChange({ ...def, solution: found.solution });
        if (found.status === "multiple") {
            toast("The puzzle has several solutions. The app uses the first solution that it finds.", {
                kind: "info",
                key: "fog-solution",
            });
        }
    };
    const hidden = def?.fog?.hidden ?? [];
    const controls: FogControls = {
        active,
        start: () => {
            stopOtherTools();
            setPlacing(true);
        },
        hidden,
        reveal,
        setReveal,
        hasSolution: !!def?.solution && Object.keys(def.solution).length > 0,
        findSolution,
        finding,
        clear: () => setFog([]),
    };

    /** A drag on the board ends: hide (or reveal) the cells that it covered. */
    const onBoardEnd = (selection: ReadonlySet<CellId>) => {
        if (selection.size === 0 || !controls.hasSolution) return;
        setFog(reveal ? hidden.filter((c) => !selection.has(c)) : [...new Set([...hidden, ...selection])]);
    };

    return { controls, active, onBoardEnd };
}
