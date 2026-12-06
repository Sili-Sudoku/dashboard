import { useState } from "react";

import { isDefinitionRef, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import DynamicRuleEditor from "@/features/author/dynamic-rule-editor/index.tsx";
import RuleEditor from "@/features/author/rule-editor/index.tsx";
import type { VisualBuilderState } from "@/features/author/hooks/use_visual_builder.ts";

import ConstraintList from "../components/constraint-list/index.tsx";
import FogForm from "../components/fog-form/index.tsx";
import PlacementForm from "../components/placement-form/index.tsx";
import ToolPalette from "../components/tool-palette/index.tsx";
import "./style.css";

interface Props {
    def: PuzzleDefinition | undefined;
    state: VisualBuilderState;
}

/** Visual drag-and-drop puzzle authoring: a palette of definitions, a param form for each, and the list of
 *  constraints already placed. It has no board of its own. The author picks a definition, then clicks or drags
 *  on the one PuzzlePlayer board of the Author page, and the highlighted field mirrors that selection
 *  (see use_visual_builder.ts).
 *  It covers only the definitions that have an authoring schema. The JSON tab reaches all others
 *  (the same rule as the f-puzzles importer: cover the common types and never silently drop the rest). */
export default function VisualBuilder({ def, state }: Props) {
    const { fog, rule, activeSchema, cancelPlacing } = state;

    // The placed constraint that has its colour and style panel open.
    const [styling, setStyling] = useState<number | null>(null);

    if (!def) {
        return <p className="author-notice">Fix the JSON errors in the JSON tab to use the visual builder.</p>;
    }

    return (
        <div className="visual-builder">
            <ToolPalette def={def} state={state} />
            {fog.active && <FogForm fog={fog} onDone={cancelPlacing} />}

            {rule.active && rule.kind === "constraint" && <RuleEditor rule={rule} />}
            {rule.active && rule.kind === "dynamic" && (
                <DynamicRuleEditor
                    rule={rule}
                    constraintNames={def.constraints.flatMap((c) =>
                        isDefinitionRef(c)
                            ? [c.use]
                            : "name" in (c as object)
                              ? [String((c as { name: unknown }).name)]
                              : [],
                    )}
                    onAdd={rule.addDynamic}
                />
            )}

            {activeSchema && (
                <PlacementForm
                    activeSchema={activeSchema}
                    activeFieldKey={state.activeFieldKey}
                    fieldValues={state.fieldValues}
                    onActiveField={state.setActiveField}
                    onField={state.setField}
                    onAdd={state.addConstraint}
                    onDone={cancelPlacing}
                />
            )}

            <ConstraintList
                def={def}
                styling={styling}
                onStyling={setStyling}
                onRemoveConstraint={state.removeConstraint}
                onRemoveRule={state.removeRule}
                onUpdateConstraint={state.updateConstraint}
            />
        </div>
    );
}
