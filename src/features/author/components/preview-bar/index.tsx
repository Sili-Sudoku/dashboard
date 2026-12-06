import { Eye, EyeOff, Redo2, TriangleAlert, Undo2 } from "lucide-react";

import Button from "@/components/ui/button/index.tsx";

/** Changes "antiking#56, antiking#73, thermometer#2" to "antiking ×2, thermometer#2".
 *  A global rule can have hundreds of violating cell pairs.
 *  A list of every id made the notice a wall of text. */
const summarizeConflicts = (ids: ReadonlySet<string>): string => {
    const byKind = new Map<string, string[]>();
    for (const id of ids) {
        const kind = id.split("#")[0];
        byKind.set(kind, [...(byKind.get(kind) ?? []), id]);
    }
    return [...byKind].map(([kind, list]) => (list.length > 1 ? `${kind} ×${list.length}` : list[0])).join(", ");
};

/** The bar above the preview: Edit or Test as solver, puzzle undo and redo, the conflict notice, and Show solution. */
export default function PreviewBar({
    testing,
    onTesting,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    conflicts,
    hasSolution,
    showSolution,
    onShowSolution,
}: {
    testing: boolean;
    onTesting: (testing: boolean) => void;
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    conflicts: ReadonlySet<string>;
    hasSolution: boolean;
    showSolution: boolean;
    onShowSolution: (show: boolean) => void;
}) {
    return (
        <div className="author-preview-bar">
            <span className="segmented" role="group" aria-label="Preview mode">
                <button
                    type="button"
                    className={testing ? undefined : "active"}
                    aria-pressed={!testing}
                    onClick={() => onTesting(false)}
                >
                    Edit
                </button>
                <button
                    type="button"
                    className={testing ? "active" : undefined}
                    aria-pressed={testing}
                    onClick={() => onTesting(!testing)}
                >
                    Test as solver
                </button>
            </span>
            {!testing && (
                <span className="author-preview-history">
                    <Button
                        variant="flat"
                        icon
                        type="button"
                        aria-label="Undo puzzle edit"
                        disabled={!canUndo}
                        onClick={onUndo}
                    >
                        <Undo2 size={16} />
                    </Button>
                    <Button
                        variant="flat"
                        icon
                        type="button"
                        aria-label="Redo puzzle edit"
                        disabled={!canRedo}
                        onClick={onRedo}
                    >
                        <Redo2 size={16} />
                    </Button>
                </span>
            )}
            {!testing && conflicts.size > 0 && (
                // This is in the bar (one row that is always there), not in a paragraph above the board.
                // So when it appears, it never pushes the board down.
                <span className="author-conflict" role="status" tabIndex={0}>
                    <TriangleAlert size={15} aria-hidden="true" />
                    <span className="author-conflict-text">
                        Conflicts with the solution: {summarizeConflicts(conflicts)}
                    </span>
                    <span className="author-conflict-count">{conflicts.size}</span>
                    <span className="author-conflict-tip">
                        These conflict with the declared solution (shown in red): {summarizeConflicts(conflicts)}
                    </span>
                </span>
            )}
            {!testing && hasSolution && (
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    active={showSolution}
                    aria-pressed={showSolution}
                    aria-label="Show solution"
                    onClick={() => onShowSolution(!showSolution)}
                >
                    {showSolution ? <EyeOff size={15} /> : <Eye size={15} />}
                    <span className="author-bar-text">Show solution</span>
                </Button>
            )}
        </div>
    );
}
