import { useState } from "react";
import { Info, PartyPopper } from "lucide-react";

import Sheet from "@/components/ui/sheet/index.tsx";
import { useMediaQuery } from "@/hooks/use_media_query.ts";
import type { MenuItem } from "@/components/ui/overflow-menu/index.tsx";
import type { CompiledPuzzle } from "@/engine/runtime/puzzle.ts";
import type { PuzzleSession } from "@/engine/runtime/session.ts";

import NumberPad from "../number-pad";
import Controls from "../controls";
import ConstraintPanel from "../constraint-panel";
import { statusText } from "../constraint-panel/status_text.ts";
import HotkeyLegend from "../hotkey-legend";
import PuzzleIntro, { type IntroProps } from "../puzzle-intro";

/** A phone in portrait. The keys are at the bottom of the screen there (style.css), and the rules are in a sheet.
 *  Keep it equal to the media query of that block in ../../style.css. */
const PHONE_PORTRAIT = "(max-width: 820px) and (orientation: portrait)";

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
    intro,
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
    /** The introduction popup (see PuzzleIntro). Without it, the Rules bar opens the list of constraints. */
    intro?: IntroProps;
}) {
    const evaluation = session.evaluation;
    const phone = useMediaQuery(PHONE_PORTRAIT);
    const [rulesOpen, setRulesOpen] = useState(false);
    const reference = (alwaysOpen: boolean) => <Reference puzzle={puzzle} session={session} alwaysOpen={alwaysOpen} />;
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

            <section
                className="pp-group pp-solve"
                aria-label="Solving controls"
                data-keys={puzzle.domain.filter((v) => v !== 0).length <= 9 ? "compact" : "large"}
            >
                {phone && (
                    // The rules are one tap away, always in sight, on top of the keys. They open in a sheet.
                    <button
                        type="button"
                        className="btn btn-flat pp-rules"
                        aria-haspopup="dialog"
                        onClick={() => (intro ? intro.onOpen() : setRulesOpen(true))}
                    >
                        <span className="pp-rules-title">{puzzle.metadata.title}</span>
                        <span className="pp-rules-open">
                            Rules <Info size={15} />
                        </span>
                    </button>
                )}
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

            {intro?.open && (
                <PuzzleIntro
                    title={puzzle.metadata.title}
                    byline={intro.byline}
                    onBylineClick={intro.onBylineClick}
                    description={puzzle.metadata.description}
                    evaluation={evaluation}
                    onClose={intro.onClose}
                    onItsOwn={intro.onItsOwn}
                />
            )}
            {phone ? (
                rulesOpen && (
                    <Sheet
                        title="Rules and constraints"
                        subtitle={statusText(evaluation)}
                        docked
                        className="pp-rules-sheet"
                        onClose={() => setRulesOpen(false)}
                    >
                        {reference(true)}
                    </Sheet>
                )
            ) : (
                <section className="pp-group pp-reference" aria-label="Reference">
                    {reference(false)}
                </section>
            )}
        </aside>
    );
}

function Reference({
    puzzle,
    session,
    alwaysOpen,
}: {
    puzzle: CompiledPuzzle;
    session: PuzzleSession;
    alwaysOpen: boolean;
}) {
    return (
        <>
            <ConstraintPanel
                evaluation={session.evaluation}
                description={puzzle.metadata.description}
                selection={session.getSelection()}
                alwaysOpen={alwaysOpen}
            />
            <HotkeyLegend />
        </>
    );
}
