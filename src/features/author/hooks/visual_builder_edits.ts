import type { CellId } from "@/engine/runtime/geometry.ts";
import { isDefinitionRef, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { DYNAMIC_TOOL, FOG_TOOL, RULE_TOOL } from "./visual_builder_types.ts";
import type { AuthoringField, AuthoringSchema, FieldValue } from "@/engine/authoring/schema.ts";

export const withoutRules = (def: PuzzleDefinition): PuzzleDefinition => {
    const copy = { ...def };
    delete copy.rules;
    return copy;
};

/** The puzzle with no `fog` field at all. An empty `fog` field is not the same as no `fog` field. */
export const withoutFog = (def: PuzzleDefinition): PuzzleDefinition => {
    const copy = { ...def };
    delete copy.fog;
    return copy;
};

export const applySelectionToField = (field: AuthoringField, selection: ReadonlySet<CellId>): FieldValue => {
    if (field.kind === "cell") {
        const [first] = selection;
        return first;
    }
    const cells = [...selection];
    return field.kind === "cells" && field.max !== undefined ? cells.slice(0, field.max) : cells;
};

/** True when `schema` takes no parameters and the puzzle already has it. */
export const isGlobalPlaced = (def: PuzzleDefinition | undefined, schema: AuthoringSchema): boolean =>
    schema.fields.length === 0 && !!def?.constraints.some((c) => isDefinitionRef(c) && c.use === schema.name);

/** The puzzle without the constraints of a tool. */
export const withoutTool = (def: PuzzleDefinition, name: string): PuzzleDefinition => {
    const stripped = {
        ...def,
        constraints: def.constraints.filter((c) =>
            name === RULE_TOOL ? isDefinitionRef(c) : !(isDefinitionRef(c) && c.use === name),
        ),
    };
    // Fog and dynamic rules are not constraints.
    // When the author removes their tool, the field of the puzzle goes too.
    if (name === FOG_TOOL) return withoutFog(stripped);
    if (name === DYNAMIC_TOOL) return withoutRules(stripped);
    return stripped;
};
