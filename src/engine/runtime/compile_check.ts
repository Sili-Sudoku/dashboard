/** The first checks of `compilePuzzle`, before any constraint is expanded. */

import { createGeometry, type CellId, type Geometry } from "@/engine/runtime/geometry.ts";
import { PUZZLE_FORMAT_VERSION, type PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { validateObjects } from "@/engine/runtime/compile_objects.ts";

/** The parts of a definition that compile checks first: the geometry, the domain, the regions and the givens. */
export interface CheckedDefinition {
    geometry: Geometry;
    domain: readonly number[];
    regions: Record<string, readonly CellId[]>;
    givens: Record<CellId, number>;
}

/** Checks the format, the geometry, the domain, the regions, the givens, the solution, the fog and the objects. */
export const checkDefinition = (def: PuzzleDefinition): CheckedDefinition | Error => {
    if (def.version !== PUZZLE_FORMAT_VERSION) {
        return new Error(`unsupported puzzle format version: ${String(def.version)}`);
    }
    if (!def.metadata?.id) return new Error("puzzle metadata.id is required");

    let geometry: Geometry;
    try {
        geometry = createGeometry(def.geometry);
    } catch (err) {
        return err instanceof Error ? err : new Error(String(err));
    }

    const domain = def.domain?.values ?? [];
    if (domain.length === 0) return new Error("puzzle domain.values must be non-empty");
    if (new Set(domain).size !== domain.length) return new Error("puzzle domain.values has duplicates");

    const builtinSelectors = new Set(geometry.regionSelectors);
    const regions: Record<string, readonly CellId[]> = {};
    for (const [name, cells] of Object.entries(def.regions ?? {})) {
        if (builtinSelectors.has(name)) {
            return new Error(`region "${name}" has the same name as a built-in selector`);
        }
        for (const c of cells) {
            if (!geometry.has(c)) return new Error(`region "${name}" references unknown cell "${c}"`);
        }
        regions[name] = cells;
    }

    const givens: Record<CellId, number> = {};
    for (const [cell, value] of Object.entries(def.givens ?? {})) {
        if (!geometry.has(cell)) return new Error(`given references unknown cell "${cell}"`);
        if (!domain.includes(value)) {
            return new Error(`given ${cell}=${value} is outside the puzzle domain`);
        }
        givens[cell] = value;
    }

    if (def.solution) {
        for (const [cell, value] of Object.entries(def.solution)) {
            if (!geometry.has(cell)) return new Error(`solution references unknown cell "${cell}"`);
            if (!domain.includes(value)) return new Error(`solution ${cell}=${value} is outside the domain`);
        }
    }

    if (def.fog) {
        if (!def.solution) {
            return new Error(
                "puzzle declares fog but has no solution. Fog needs a solution to know when the puzzle is solved",
            );
        }
        for (const cell of def.fog.hidden) {
            if (!geometry.has(cell)) return new Error(`fog.hidden references unknown cell "${cell}"`);
        }
    }

    const objectError = validateObjects(def.objects ?? [], geometry);
    if (objectError) return objectError;
    return { geometry, domain, regions, givens };
};
