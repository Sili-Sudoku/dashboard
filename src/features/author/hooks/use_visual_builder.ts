import { useState } from "react";

import type { CellId } from "@/engine/runtime/geometry.ts";
import {
    isDefinitionRef,
    type ConstraintSpec,
    type PuzzleDefinition,
    type VisualObject,
} from "@/engine/runtime/puzzle.ts";

import { useFogTool } from "./use_fog_tool.ts";
import { usePlacingTool } from "./use_placing_tool.ts";
import { useRuleTool } from "./use_rule_tool.ts";
import { withoutRules, withoutTool } from "./visual_builder_edits.ts";
import { DYNAMIC_TOOL, FOG_TOOL, RULE_TOOL, type Toolbox, type VisualBuilderState } from "./visual_builder_types.ts";

export { isGlobalPlaced } from "./visual_builder_edits.ts";
export { DYNAMIC_TOOL, FOG_TOOL, RULE_TOOL } from "./visual_builder_types.ts";
export type { FogControls, RuleControls, Toolbox, VisualBuilderState } from "./visual_builder_types.ts";

/**
 * All the state and logic of the visual builder. The author picks a definition, then clicks or drags on the board
 * to place it. The board is the ordinary PuzzlePlayer of the Author page, and the gesture is the same as selecting
 * cells for digit entry (see `onSelectionChange` of PuzzlePlayer).
 *
 * The "active" cell field mirrors the live selection. The hook derives it on every render and does not copy it
 * into state, so a drag has an immediate effect.
 * `setActiveField` switches fields, for schemas with more than one cell field (the bulb and shaft of arrow,
 * the cells and cloneCells of clone). It first freezes the value of the old field.
 * `onBoardSelectionEnd` commits the constraint when the drag supplied the last missing value, so a definition
 * that needs only cells has no "Add" click. A definition with no fields (antiknight) commits when picked.
 */
export const useVisualBuilder = (
    def: PuzzleDefinition | undefined,
    selection: ReadonlySet<CellId>,
    onChange: (next: PuzzleDefinition) => void,
    toolbox: Toolbox,
): VisualBuilderState => {
    // Only one tool is in use at a time. The parent owns the flags of the fog tool and the rule tool,
    // so that each tool can end the others when it starts.
    const [fogPlacing, setFogPlacing] = useState(false);
    const [rulePlacing, setRulePlacing] = useState(false);
    const { tools } = toolbox;
    const placing = usePlacingTool({
        def,
        selection,
        onChange,
        tools,
        stopOtherTools: () => {
            setFogPlacing(false);
            setRulePlacing(false);
        },
    });
    const fogTool = useFogTool({
        def,
        onChange,
        tools,
        placing: fogPlacing,
        setPlacing: setFogPlacing,
        stopOtherTools: () => {
            placing.clear();
            setRulePlacing(false);
        },
    });
    const ruleTool = useRuleTool({
        def,
        selection,
        onChange,
        tools,
        placing: rulePlacing,
        setPlacing: setRulePlacing,
        stopOtherTools: () => {
            placing.clear();
            setFogPlacing(false);
        },
    });

    // The board tints the fogged cells during authoring. Thus the author sees where the fog is
    // before the puzzle has a solution. (The real fog needs a solution to show at all.)
    const previewObjects: readonly VisualObject[] = def?.fog?.hidden.length
        ? [
              ...placing.preview,
              {
                  kind: "region",
                  cells: def.fog.hidden,
                  style: { fill: "var(--fog-line)", stroke: "none", opacity: 0.4, z: 5 },
              },
          ]
        : placing.preview;

    const onBoardSelectionEnd = () => {
        if (ruleTool.active) ruleTool.onBoardEnd();
        else if (fogTool.active) fogTool.onBoardEnd(selection);
        else placing.commitOnBoardEnd();
    };

    const pinTool = (name: string) => {
        if (!tools.includes(name)) toolbox.onChange([...tools, name]);
    };

    // A tool that the puzzle used stays in the toolbox after the author removes its constraint.
    const removeConstraint = (index: number) => {
        if (!def) return;
        const removed = def.constraints[index];
        const next = { ...def, constraints: def.constraints.filter((_, i) => i !== index) };
        if (removed && isDefinitionRef(removed) && !tools.includes(removed.use)) {
            toolbox.onChange([...tools, removed.use], next);
        } else onChange(next);
    };

    const removeRule = (index: number) => {
        if (!def) return;
        const rules = (def.rules ?? []).filter((_, i) => i !== index);
        onChange(rules.length > 0 ? { ...def, rules } : withoutRules(def));
    };

    const updateConstraint = (index: number, spec: ConstraintSpec) => {
        if (!def) return;
        onChange({ ...def, constraints: def.constraints.map((c, i) => (i === index ? spec : c)) });
    };

    const removeTool = (name: string) => {
        if (
            placing.activeSchema?.name === name ||
            (name === FOG_TOOL && fogPlacing) ||
            ((name === RULE_TOOL || name === DYNAMIC_TOOL) && rulePlacing)
        ) {
            placing.cancelPlacing();
        }
        if (name === RULE_TOOL || name === DYNAMIC_TOOL) ruleTool.reset();
        const next = def && withoutTool(def, name);
        toolbox.onChange(
            tools.filter((t) => t !== name),
            next,
        );
    };

    return {
        fog: fogTool.controls,
        rule: ruleTool.controls,
        tools,
        pinTool,
        removeTool,
        activeSchema: placing.activeSchema,
        activeCellFields: placing.activeCellFields,
        activeFieldKey: placing.activeFieldKey,
        fieldValues: placing.fieldValues,
        previewObjects,
        startPlacing: placing.startPlacing,
        cancelPlacing: placing.cancelPlacing,
        setField: placing.setField,
        setActiveField: placing.setActiveField,
        onBoardSelectionEnd,
        addConstraint: placing.addConstraint,
        removeConstraint,
        removeRule,
        updateConstraint,
    };
};
