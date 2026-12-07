/** f-puzzles JSON -> PuzzleDefinition. See `fpuzzles.ts` for what is covered. */

import { decompressFromBase64 } from "lz-string";
import { LIMITS } from "@/engine/runtime/serialization.ts";
import type { CellId } from "@/engine/runtime/geometry.ts";
import { slugify } from "@/engine/interop/shared.ts";
import type { ConstraintSpec, PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { type FPuzzlesCell, type ImportResult } from "@/engine/interop/fpuzzles_format.ts";
import { readLayout } from "@/engine/interop/fpuzzles_import_layout.ts";
import {
    readShapeClues,
    readValueClues,
    readNegativeClues,
    type ClueContext,
} from "@/engine/interop/fpuzzles_import_clues.ts";

export const KNOWN_TOP_LEVEL_KEYS = new Set([
    "size",
    "grid",
    "title",
    "author",
    "ruleset",
    "solution",
    "killercage",
    "thermometer",
    "arrow",
    "difference",
    "ratio",
    "odd",
    "even",
    "diagonal+",
    "diagonal-",
    "antiknight",
    "antiking",
    "disjointgroups",
    "nonconsecutive",
    "palindrome",
    "clone",
    "quadruple",
    "minimum",
    "maximum",
    "xv",
    "littlekillersum",
    "sandwichsum",
    "betweenline",
    "negative",
]);

/**
 * f-puzzles.com shares a puzzle as a URL with a "load" query parameter (`?load=<payload>`).
 * The payload is the JSON, lz-string-compressed and base64-encoded. It is not raw JSON.
 * A real share link confirmed this.
 * It also confirmed that the payload is NOT percent-encoded: it has literal "+" and "/" base64 characters.
 * So this code deliberately does not use `URLSearchParams` or `decodeURIComponent`.
 * Those apply form-urlencoded decoding. That decoding turns a literal "+" into a space
 * and silently corrupts the payload.
 */
const extractShareLinkPayload = (text: string): string => {
    const m = /[?&]load=([^&#]+)/.exec(text);
    return m ? m[1] : text;
};

/** The JSON object of the input: raw JSON, a share link, or the "load" payload alone. */
const readInput = (input: unknown): Record<string, unknown> | Error => {
    let data: unknown = input;
    if (typeof input === "string") {
        const trimmed = input.trim();
        if (trimmed.length > LIMITS.jsonChars) return new Error("the input is too long");
        let jsonText = trimmed;
        if (!trimmed.startsWith("{")) {
            const payload = extractShareLinkPayload(trimmed);
            if (payload.length > LIMITS.lzInputChars) return new Error("the f-puzzles share link is too long");
            // The input is not raw JSON. Treat it as a share link (a full URL, or only the "load"
            // payload copied alone) and try to decompress it first.
            const decompressed = decompressFromBase64(payload);
            if (!decompressed) {
                return new Error(
                    "input is not f-puzzles JSON and not an f-puzzles share link that the importer can decode",
                );
            }
            if (decompressed.length > LIMITS.jsonChars) {
                return new Error("the f-puzzles data is too large when unpacked");
            }
            jsonText = decompressed;
        }
        try {
            data = JSON.parse(jsonText);
        } catch (err) {
            return new Error(`invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    if (typeof data !== "object" || data === null) return new Error("f-puzzles input must be an object");
    return data as Record<string, unknown>;
};

export const importFPuzzles = (input: unknown): ImportResult | Error => {
    const src = readInput(input);
    if (src instanceof Error) return src;

    const size = src.size;
    if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) {
        return new Error('"size" must be a positive integer. The importer supports only square grids');
    }
    if (size * size > LIMITS.cells) {
        return new Error(`the grid is too large (${size}x${size}, the limit is ${LIMITS.cells} cells)`);
    }

    const grid = src.grid;
    if (
        !Array.isArray(grid) ||
        grid.length !== size ||
        grid.some((row) => !Array.isArray(row) || row.length !== size)
    ) {
        return new Error(`"grid" must be a ${size}x${size} array matching "size"`);
    }

    const warnings: string[] = [];
    const domain = Array.from({ length: size }, (_, i) => i + 1);
    const givens: Record<CellId, number> = {};

    let allHaveRegion = true;
    const byRegion = new Map<number, CellId[]>();

    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            const fc = (grid as FPuzzlesCell[][])[r][c];
            const cell: CellId = `r${r + 1}c${c + 1}`;
            if (fc && typeof fc.value === "number" && fc.value > 0 && fc.given) {
                givens[cell] = fc.value;
            }
            if (fc && typeof fc.region === "number" && Number.isInteger(fc.region)) {
                const group = byRegion.get(fc.region) ?? [];
                group.push(cell);
                byRegion.set(fc.region, group);
            } else {
                allHaveRegion = false;
            }
        }
    }

    const layout = readLayout(src, size, grid as FPuzzlesCell[][], byRegion, allHaveRegion, warnings);
    const constraints: ConstraintSpec[] = [layout.sudokuRef];
    const ctx: ClueContext = { src, size, layout, warnings, constraints };
    readShapeClues(ctx);
    const pairs = readValueClues(ctx);
    readNegativeClues(ctx, pairs, KNOWN_TOP_LEVEL_KEYS);

    let solution: Record<CellId, number> | undefined;
    const rawSolution = src.solution;
    if (Array.isArray(rawSolution) && rawSolution.length === size * size) {
        const parsed = (rawSolution as unknown[]).map((v) => (typeof v === "string" ? Number(v) : v));
        if (parsed.every((v): v is number => typeof v === "number" && Number.isFinite(v) && domain.includes(v))) {
            solution = {};
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    solution[`r${r + 1}c${c + 1}`] = parsed[r * size + c];
                }
            }
        } else {
            warnings.push('"solution" is present but not valid. The importer ignores it');
        }
    }

    const title = typeof src.title === "string" && src.title.length > 0 ? src.title : "Imported f-puzzles";
    const puzzle: PuzzleDefinition = {
        version: 1,
        metadata: {
            id: `fpuzzles-${slugify(title)}`,
            title,
            ...(typeof src.author === "string" && src.author ? { author: src.author } : {}),
            ...(typeof src.ruleset === "string" && src.ruleset ? { description: src.ruleset } : {}),
        },
        geometry: layout.geometry,
        domain: { values: domain },
        ...(layout.regions ? { regions: layout.regions } : {}),
        ...(Object.keys(givens).length > 0 ? { givens } : {}),
        constraints,
        ...(solution ? { solution } : {}),
    };

    return { puzzle, warnings };
};
