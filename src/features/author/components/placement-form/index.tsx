import {
    isSchemaComplete,
    type AuthoringField,
    type AuthoringSchema,
    type FieldValue,
} from "@/engine/authoring/schema.ts";
import Button from "@/components/ui/button/index.tsx";

/** The form of a definition that is being placed: its cell fields, its typed parameters, and the Add button. */
export default function PlacementForm({
    activeSchema,
    activeFieldKey,
    fieldValues,
    onActiveField,
    onField,
    onAdd,
    onDone,
}: {
    activeSchema: AuthoringSchema;
    activeFieldKey: string | undefined;
    fieldValues: Readonly<Record<string, FieldValue>>;
    onActiveField: (key: string) => void;
    onField: (key: string, value: FieldValue) => void;
    onAdd: () => void;
    onDone: () => void;
}) {
    return (
        <div className="visual-builder-form">
            {activeSchema.fields.filter((f) => f.kind === "cell" || f.kind === "cells").length > 1 && (
                <p className="author-hint">Click a field below, then drag on the board to fill it.</p>
            )}
            {activeSchema.fields.map((f) => {
                if (f.kind === "cell" || f.kind === "cells") {
                    const v = fieldValues[f.key];
                    const summary =
                        f.kind === "cell"
                            ? (v as string | undefined) || "(drag on the board)"
                            : Array.isArray(v) && v.length > 0
                              ? v.join(", ")
                              : "(drag on the board)";
                    return (
                        <button
                            key={f.key}
                            type="button"
                            className={`visual-builder-cell-field ${activeFieldKey === f.key ? "active" : ""}`}
                            onClick={() => onActiveField(f.key)}
                        >
                            <span className="visual-builder-cell-field-label">{f.label}:</span>
                            <span className="visual-builder-cell-field-value">{summary}</span>
                        </button>
                    );
                }
                return null;
            })}

            {activeSchema.fields
                .filter(
                    (f): f is Extract<AuthoringField, { kind: "number" | "boolean" | "numberList" }> =>
                        f.kind === "number" || f.kind === "boolean" || f.kind === "numberList",
                )
                .map((f) => (
                    <label key={f.key} className="visual-builder-param">
                        {f.kind === "boolean" ? (
                            <>
                                <input
                                    type="checkbox"
                                    checked={(fieldValues[f.key] as boolean | undefined) ?? f.default}
                                    onChange={(e) => onField(f.key, e.target.checked)}
                                />
                                {f.label}
                            </>
                        ) : f.kind === "number" ? (
                            <>
                                {f.label}
                                <input
                                    type="number"
                                    value={fieldValues[f.key] === undefined ? "" : (fieldValues[f.key] as number)}
                                    onChange={(e) =>
                                        onField(f.key, e.target.value === "" ? undefined : Number(e.target.value))
                                    }
                                />
                            </>
                        ) : (
                            <>
                                {f.label}
                                <input
                                    type="text"
                                    placeholder="e.g. 3,3"
                                    onChange={(e) => {
                                        const nums = e.target.value
                                            .split(",")
                                            .map((s) => Number(s.trim()))
                                            .filter((n) => Number.isFinite(n));
                                        onField(f.key, nums.length > 0 ? nums : undefined);
                                    }}
                                />
                            </>
                        )}
                    </label>
                ))}

            <div className="visual-builder-actions">
                {/* A drag on the board places the constraint by itself. The Add button
                            exists only for schemas that also need typed input (the sum of xv, and so on). */}
                {activeSchema.fields.some((f) => f.kind === "number" || f.kind === "numberList") && (
                    <Button
                        size="sm"
                        variant="primary"
                        type="button"

                        onClick={onAdd}
                        disabled={!isSchemaComplete(activeSchema, fieldValues)}
                    >
                        Add {activeSchema.label}
                    </Button>
                )}
                <Button size="sm" type="button" onClick={onDone}>
                    Done
                </Button>
            </div>
        </div>
    );
}
