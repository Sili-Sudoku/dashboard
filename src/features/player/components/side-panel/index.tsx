import { PartyPopper } from "lucide-react";

import type { MenuItem } from "@/components/ui/overflow-menu/index.tsx";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import type { PuzzleSession } from "@/engine/runtime/session.ts";

import NumberPad from "../number-pad";
import Controls from "../controls";
import ConstraintPanel from "../constraint-panel";
import HotkeyLegend from "../hotkey-legend";

/** The sidebar of the player: the live regions for screen readers, the pad and controls, and the reference panels. */
export default function SidePanel({
    puzzle,
    session,
    announcement,
    readout,
    palette,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    onReset,
    onCheck,
    extraItems,
}: {
    puzzle: CompiledPuzzle;
    session: PuzzleSession;
    announcement: string;
    readout: string;
    palette: readonly string[];
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    onReset: () => void;
    onCheck: (() => void) | undefined;
    extraItems: MenuItem[];
}) {
    const evaluation = session.evaluation;
    return (
        <aside className="pp-side">
            {/* The board is an SVG without per-cell DOM.
                A screen reader learns the cursor position and the cell content from this region. */}
            <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {announcement}
            </div>
            <div className="sr-only" role="status" aria-live="assertive" aria-atomic="true">
                {readout}
            </div>
            {evaluation.complete && (
                <div className="pp-complete" role="status">
                    <PartyPopper size={18} /> Solved!
                </div>
            )}

            <section className="pp-group pp-solve" aria-label="Solving controls">
                <NumberPad
                    values={puzzle.domain}
                    palette={palette}
                    mode={session.inputMode}
                    onInput={(v) => session.input(v)}
                    onErase={() => session.erase()}
                    onModeChange={(m) => session.setInputMode(m)}
                />

                <Controls
                    canUndo={canUndo}
                    canRedo={canRedo}
                    onUndo={onUndo}
                    onRedo={onRedo}
                    onReset={onReset}
                    onCheck={onCheck}
                    extraItems={extraItems}
                />
            </section>

            <section className="pp-group pp-reference" aria-label="Reference">
                <ConstraintPanel
                    evaluation={evaluation}
                    description={puzzle.metadata.description}
                    selection={session.getSelection()}
                />
                <HotkeyLegend />
            </section>
        </aside>
    );
}
