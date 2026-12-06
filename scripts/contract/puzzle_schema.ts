import { LIMITS } from "../../src/engine/runtime/serialization.ts";
import { PUZZLE_FORMAT_VERSION } from "../../src/engine/runtime/puzzle.ts";

const cellId = { type: "string", pattern: "^(g\\d+/)?r\\d+c\\d+$" };
const cellMap = { type: "object", additionalProperties: { type: "integer" }, propertyNames: cellId };
const text = (maxLength: number) => ({ type: "string", maxLength });

/**
 * JSON Schema for PuzzleDefinition. It checks the shape and the size limits. The meaning of a constraint is the
 * engine's job (validate-puzzle), so a constraint is any array here.
 */
export const puzzleSchema = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://sudoku.silical.dev/puzzle-definition.schema.json",
    title: "PuzzleDefinition",
    description: "A Sili Sudoku puzzle. All text fields are plain text.",
    type: "object",
    required: ["version", "metadata", "geometry", "domain", "constraints"],
    properties: {
        version: { const: PUZZLE_FORMAT_VERSION },
        metadata: {
            type: "object",
            required: ["id", "title"],
            properties: {
                id: { ...text(LIMITS.id), minLength: 1 },
                title: text(LIMITS.title),
                author: { ...text(LIMITS.author), description: "Author credit. Plain text." },
                source: {
                    ...text(LIMITS.source),
                    description:
                        "Where the puzzle came from: an https link. Shown as text; opens only after a confirm.",
                },
                description: text(LIMITS.description),
                difficulty: text(LIMITS.difficulty),
                tags: { type: "array", maxItems: LIMITS.tags, items: text(LIMITS.tag) },
            },
        },
        geometry: {
            type: "object",
            required: ["type"],
            properties: {
                type: { enum: ["grid", "composite"] },
                width: { type: "integer", minimum: 1 },
                height: { type: "integer", minimum: 1 },
                boxWidth: { type: "integer", minimum: 1 },
                boxHeight: { type: "integer", minimum: 1 },
            },
        },
        domain: {
            type: "object",
            required: ["values"],
            properties: { values: { type: "array", minItems: 1, items: { type: "integer" } } },
        },
        regions: { type: "object", additionalProperties: { type: "array", items: cellId } },
        givens: cellMap,
        solution: cellMap,
        fog: { type: "object", required: ["hidden"], properties: { hidden: { type: "array", items: cellId } } },
        rules: { type: "array", items: { type: "object", required: ["when", "then"] } },
        objects: { type: "array", items: { type: "object" } },
        constraints: { type: "array", items: { type: ["array", "object"] } },
        presentation: { type: "object" },
    },
};
