import Button from "@/components/ui/button/index.tsx";
import type { FogControls } from "@/features/author/hooks/use_visual_builder.ts";

/** The form of the fog tool: hide or reveal cells with a drag on the board. */
export default function FogForm({ fog, onDone }: { fog: FogControls; onDone: () => void }) {
    return (
        <div className="visual-builder-form" aria-label="Fog">
            {fog.hasSolution ? (
                <p className="author-hint">
                    {fog.reveal
                        ? "Drag on the board to reveal cells."
                        : "Drag on the board to hide cells. Each cell shows when it is solved."}
                    {fog.hidden.length > 0 &&
                        ` ${fog.hidden.length} cell${fog.hidden.length === 1 ? " is" : "s are"} hidden.`}
                </p>
            ) : (
                <>
                    <p className="author-hint">
                        Fog shows cells when they are solved. The puzzle needs a solution first.
                    </p>
                    <div className="visual-builder-actions">
                        <Button
                            size="sm"
                            type="button"

                            disabled={fog.finding}
                            onClick={() => void fog.findSolution()}
                        >
                            {fog.finding ? "Solving…" : "Find solution"}
                        </Button>
                    </div>
                </>
            )}
            {fog.hidden.length > 0 && (
                <label className="visual-builder-param">
                    <input type="checkbox" checked={fog.reveal} onChange={(e) => fog.setReveal(e.target.checked)} />
                    Reveal instead of hide
                </label>
            )}
            <div className="visual-builder-actions">
                <Button
                    size="sm"
                    type="button"

                    disabled={fog.hidden.length === 0}
                    onClick={fog.clear}
                >
                    Clear fog
                </Button>
                <Button size="sm" type="button" onClick={onDone}>
                    Done
                </Button>
            </div>
        </div>
    );
}
