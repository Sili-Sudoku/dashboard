import { Palette, X } from "lucide-react";

import { summarizeConstraint } from "@/engine/authoring/schema.ts";
import { describeExpr } from "@/engine/authoring/rule_tree.ts";
import {
    isDefinitionRef,
    type ConstraintSpec,
    type PuzzleDefinition,
    type PuzzleRule,
} from "@/engine/runtime/puzzle.ts";
import { drawsObjects } from "@/engine/authoring/style_override.ts";
import StyleEditor from "@/features/author/style-editor/index.tsx";

/** One line for a dynamic rule: its name, its condition, and its effect. */
const summarizeRule = (r: PuzzleRule): string => {
    const effects = Object.entries(r.then)
        .filter(([, v]) => v && v.length > 0)
        .map(([k, v]) => `${k} ${v.join(", ")}`)
        .join("; ");
    return `${r.id ? `${r.id}: ` : ""}when ${describeExpr(r.when)} → ${effects}`;
};

/** The constraints and the dynamic rules that the puzzle has now, each with a remove button.
 *  `styling` is the index of the constraint that has its colour and style panel open. */
export default function ConstraintList({
    def,
    styling,
    onStyling,
    onRemoveConstraint,
    onRemoveRule,
    onUpdateConstraint,
}: {
    def: PuzzleDefinition;
    styling: number | null;
    onStyling: (index: number | null) => void;
    onRemoveConstraint: (index: number) => void;
    onRemoveRule: (index: number) => void;
    onUpdateConstraint: (index: number, spec: ConstraintSpec) => void;
}) {
    return (
        <>
            {def.constraints.length > 0 && (
                <h3 className="visual-builder-heading">In this puzzle ({def.constraints.length})</h3>
            )}
            <ul className="visual-builder-list">
                {def.constraints.map((c, i) => {
                    const styleable = drawsObjects(c, def);
                    return (
                        <li key={i}>
                            <span>{summarizeConstraint(c)}</span>
                            {styleable && (
                                <button
                                    type="button"
                                    aria-label="Style constraint"
                                    aria-expanded={styling === i}
                                    onClick={() => onStyling(styling === i ? null : i)}
                                >
                                    <Palette size={14} />
                                </button>
                            )}
                            <button type="button" aria-label="Remove constraint" onClick={() => onRemoveConstraint(i)}>
                                <X size={14} />
                            </button>
                            {styleable && styling === i && isDefinitionRef(c) && (
                                <StyleEditor spec={c} onChange={(next) => onUpdateConstraint(i, next)} />
                            )}
                        </li>
                    );
                })}
            </ul>
            {(def.rules?.length ?? 0) > 0 && (
                <>
                    <h3 className="visual-builder-heading">Dynamic rules ({def.rules?.length})</h3>
                    <ul className="visual-builder-list">
                        {def.rules?.map((r, i) => (
                            <li key={i}>
                                <span>{summarizeRule(r)}</span>
                                <button type="button" aria-label="Remove dynamic rule" onClick={() => onRemoveRule(i)}>
                                    <X size={14} />
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </>
    );
}
