import { useState } from "react";

import { createGeometry, type CellId } from "@/engine/runtime/geometry.ts";
import { isDefinitionRef, type PuzzleDefinition, type VisualObject } from "@/engine/runtime/puzzle.ts";
import { definitions } from "@/engine/definitions/index.ts";
import {
    buildConstraintParams,
    cellFieldsOf,
    isSchemaComplete,
    type AuthoringSchema,
    type FieldValue,
} from "@/engine/authoring/schema.ts";

import { applySelectionToField, isGlobalPlaced } from "./visual_builder_edits.ts";

interface Input {
    def: PuzzleDefinition | undefined;
    selection: ReadonlySet<CellId>;
    onChange: (next: PuzzleDefinition) => void;
    tools: readonly string[];
    /** Ends the fog tool and the rule tool, because only one tool is in use at a time. */
    stopOtherTools: () => void;
}

/** The tool that places a definition (a thermometer, an antiknight, ...): the schema that is picked, the values of
 *  its fields, and the preview of the constraint in progress. */
export function usePlacingTool({ def, selection, onChange, tools, stopOtherTools }: Input) {
    const [placingSchema, setActiveSchema] = useState<AuthoringSchema | undefined>();
    // A tool counts as placed only while it is in the toolbox (or the puzzle uses it).
    // Thus an undo past the pinning of a tool drops it. No form stays for a tool that is gone.
    const activeSchema =
        placingSchema &&
        (tools.includes(placingSchema.name) ||
            def?.constraints.some((c) => isDefinitionRef(c) && c.use === placingSchema.name))
            ? placingSchema
            : undefined;
    const [activeFieldKey, setActiveFieldKeyState] = useState<string | undefined>();
    // Cell/cells values only: the selection of the board, frozen when the author switches field.
    // Every commit or cancel clears them. The cells of a placed constraint never carry over to the next one.
    const [cellValues, setCellValues] = useState<Record<string, FieldValue>>({});
    // Typed params (a sum, a "strict" checkbox, ...) for each schema name. The hook keeps them across
    // placements, cancels, and a switch to another schema and back until the author changes them.
    const [paramMemory, setParamMemory] = useState<Readonly<Record<string, Readonly<Record<string, FieldValue>>>>>({});

    const activeCellFields = activeSchema ? cellFieldsOf(activeSchema) : [];
    const activeField = activeCellFields.find((f) => f.key === activeFieldKey);

    const baseValues: Record<string, FieldValue> = {
        ...cellValues,
        ...(activeSchema && paramMemory[activeSchema.name]),
    };
    const fieldValues: Record<string, FieldValue> = activeField
        ? { ...baseValues, [activeField.key]: applySelectionToField(activeField, selection) }
        : baseValues;

    // The hook derives this from the live selection on every render, like fieldValues above.
    // It is not in state. Thus the shape grows or shrinks with each cell that the drag touches.
    // It does not wait until the selection is complete enough to commit.
    // A partial selection can be too small for the definition (for example a thermometer needs 2+ cells).
    // Then the result is no preview and not an error. The renderer draws nothing for it.
    const preview: readonly VisualObject[] = (() => {
        if (!def || !activeSchema) return [];
        const definition = definitions[activeSchema.name];
        if (!definition) return [];
        const params = buildConstraintParams(activeSchema, fieldValues);
        const geometry = createGeometry(def.geometry);
        const output = definition(params, { geometry, regions: def.regions ?? {}, domain: def.domain.values });
        if (output instanceof Error) return [];
        return output.objects ?? [];
    })();

    /** Leaves the form: no schema, no field, no cells. */
    const clear = () => {
        setActiveSchema(undefined);
        setActiveFieldKeyState(undefined);
        setCellValues({});
    };

    const commit = (schema: AuthoringSchema, values: Readonly<Record<string, FieldValue>>) => {
        if (!def) return;
        const params = buildConstraintParams(schema, values);
        onChange({ ...def, constraints: [...def.constraints, { use: schema.name, ...params }] });
        setCellValues({});
        setActiveFieldKeyState(cellFieldsOf(schema)[0]?.key);
    };

    const startPlacing = (schema: AuthoringSchema) => {
        stopOtherTools();
        setCellValues({});
        if (schema.fields.length === 0) {
            setActiveSchema(undefined);
            // A global rule is on or off. A second identical copy only multiplies its violations.
            if (!isGlobalPlaced(def, schema)) commit(schema, {});
            return;
        }
        setActiveSchema(schema);
        setActiveFieldKeyState(cellFieldsOf(schema)[0]?.key);
    };

    const cancelPlacing = () => {
        stopOtherTools();
        clear();
    };

    const setCellField = (key: string, value: FieldValue) => setCellValues((v) => ({ ...v, [key]: value }));

    const setField = (key: string, value: FieldValue) => {
        if (!activeSchema) return;
        if (activeCellFields.some((f) => f.key === key)) setCellField(key, value);
        else setParamMemory((m) => ({ ...m, [activeSchema.name]: { ...m[activeSchema.name], [key]: value } }));
    };

    const setActiveField = (key: string) => {
        if (activeField) setCellField(activeField.key, applySelectionToField(activeField, selection));
        setActiveFieldKeyState(key);
    };

    /** A drag or click on the board ends: commit the constraint if the selection supplied the last missing value. */
    const commitOnBoardEnd = () => {
        if (!activeSchema || !activeFieldKey) return;
        if (!isSchemaComplete(activeSchema, fieldValues)) return;
        commit(activeSchema, fieldValues);
    };

    const addConstraint = () => {
        if (!activeSchema || !isSchemaComplete(activeSchema, fieldValues)) return;
        commit(activeSchema, fieldValues);
    };

    return {
        activeSchema,
        activeCellFields,
        activeFieldKey,
        fieldValues,
        preview,
        clear,
        startPlacing,
        cancelPlacing,
        setField,
        setActiveField,
        commitOnBoardEnd,
        addConstraint,
    };
}
