import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Import rules of the refactor spec (section 3.1), enforced by a test.
// Report mode (Phase 0): the test prints each violation and does not fail. Phase 6 sets MODE to "fail".
// The layer of a file comes from its folder. The target folders (`engine/`, `components/ui/`, ...) and the
// folders of today (`runtime/`, `interop/`, ...) both map to a layer, so the count is real before any move.
const MODE = "report" as "report" | "fail";

const SRC = resolve(import.meta.dirname);

type Layer =
    "engine" | "model" | "helpers" | "services" | "hooks" | "ui" | "board" | "feature" | "layouts" | "app" | "other";

// Imports that the spec allows between features: [importer feature, imported feature, reason].
const FEATURE_ALLOW_LIST: readonly [string, string, string][] = [
    [
        "author",
        "player",
        "The author tool tests a puzzle with the play surface. Import through features/player/index.ts",
    ],
    ["play", "player", "The play page is a thin page around the play surface. Import through features/player/index.ts"],
    [
        "author",
        "imported",
        "The author tool opens the import dialog of imported puzzles. Import through features/imported/index.ts.",
    ],
    [
        "author",
        "publish",
        "The author tool publishes the puzzle that the user builds. Import through features/publish/index.ts.",
    ],
    [
        "play",
        "imported",
        "The play page opens a puzzle from the local library. Import through features/imported/index.ts.",
    ],
    [
        "play",
        "publish",
        "The play page deletes the puzzles that the user published. Import through features/publish/index.ts.",
    ],
    ["play", "feedback", "The play page shows the ratings and comments. Import through features/feedback/index.tsx."],
    [
        "account",
        "publish",
        "The account page lists and claims the delete tokens of published puzzles. Import through features/publish/index.ts.",
    ],
    ["puzzles", "imported", "The puzzle list shows the imported puzzles. Import through features/imported/index.ts"],
    [
        "profile",
        "puzzles",
        "The profile page reuses the puzzle cards and the browse hook. Import through features/puzzles/index.ts.",
    ],
];

const TODAY_ENGINE = ["runtime", "definitions", "interop", "authoring", "puzzles"];

/** The layer and (for a feature) the feature name of a path inside src/, like "features/play/index.tsx". */
const layerOf = (rel: string): { layer: Layer; feature?: string } => {
    const [top, second] = rel.split("/");
    if (top === "engine" || TODAY_ENGINE.includes(top!)) return { layer: "engine" };
    if (top === "model") return { layer: "model" };
    if (top === "helpers") return { layer: "helpers" };
    if (top === "services") return { layer: "services" };
    if (top === "hooks") return { layer: "hooks" };
    if (top === "components" && second === "ui") return { layer: "ui" };
    if (top === "components" && second === "board") return { layer: "board" };
    if (top === "features") return { layer: "feature", feature: second };
    if (top === "layouts") return { layer: "layouts" };
    if (top === "app" || rel === "main.tsx") return { layer: "app" };
    return { layer: "other" };
};

// What a layer may import (spec 3.1, column "May import"). A layer imports itself. Anything else is a violation.
// "other" (the files of src/ outside every layer, like styles/base.css) is open to all. The app layer may import everything.
const ALLOWED: Partial<Record<Layer, Layer[]>> = {
    engine: ["engine"],
    model: ["model"],
    helpers: ["helpers", "model"],
    services: ["services", "model", "helpers"],
    hooks: ["hooks", "model", "helpers", "services", "engine"],
    ui: ["ui", "hooks", "helpers", "model"],
    board: ["board", "ui", "hooks", "helpers", "model", "engine"],
    feature: ["feature", "ui", "board", "hooks", "services", "model", "helpers", "engine"],
    layouts: ["layouts", "ui", "board", "hooks", "model", "helpers"],
};
const FORBIDDEN_PACKAGES: Partial<Record<Layer, string[]>> = {
    engine: ["react", "react-dom"],
    model: ["react", "react-dom"],
    helpers: ["react", "react-dom"],
    services: ["react", "react-dom"],
};

const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return files(path);
        return /\.(ts|tsx)$/.test(name) ? [path] : [];
    });

/** Module specifiers of import and export-from lines, and of dynamic imports. */
const specifiers = (text: string): string[] =>
    [...text.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)["']([^"']+)["']/g)].map((m) => m[1]!);

const resolveLocal = (from: string, spec: string): string | undefined => {
    if (spec.startsWith("@/")) return spec.slice(2);
    if (spec.startsWith(".")) return relative(SRC, resolve(dirname(from), spec));
    return undefined;
};

const violations = (): string[] => {
    const found: string[] = [];
    for (const file of files(SRC)) {
        const rel = relative(SRC, file);
        const from = layerOf(rel);
        for (const spec of specifiers(readFileSync(file, "utf8"))) {
            const local = resolveLocal(file, spec);
            if (local === undefined) {
                if (FORBIDDEN_PACKAGES[from.layer]?.includes(spec))
                    found.push(`${rel}: ${from.layer} imports package ${spec}`);
                continue;
            }
            const to = layerOf(local);
            if (to.layer !== "other" && ALLOWED[from.layer] && !ALLOWED[from.layer]!.includes(to.layer))
                found.push(`${rel}: ${from.layer} imports ${to.layer} (${spec})`);
            if (from.layer === "feature" && to.layer === "feature" && from.feature !== to.feature) {
                const allowed = FEATURE_ALLOW_LIST.some(([a, b]) => a === from.feature && b === to.feature);
                const viaIndex = /^features\/[^/]+(\/index(\.tsx?)?)?$/.test(local);
                if (!allowed || !viaIndex)
                    found.push(`${rel}: feature ${from.feature} imports feature ${to.feature} (${spec})`);
            }
        }
    }
    return found;
};

describe(`import boundaries (${MODE} mode)`, () => {
    it("follows the layer rules", () => {
        const found = violations();
        const byRule = new Map<string, number>();
        for (const v of found) {
            const rule = /: (.*?) \(|: (.*)$/.exec(v)?.slice(1).find(Boolean) ?? v;
            byRule.set(rule, (byRule.get(rule) ?? 0) + 1);
        }
        console.log(`boundary violations: ${found.length}\n${[...byRule].map(([r, n]) => `  ${n}  ${r}`).join("\n")}`);
        if (process.env.BOUNDARY_LIST) console.log(found.join("\n"));
        if (MODE === "fail") expect(found).toEqual([]);
    });

    it("lists a reason for every allowed feature import", () => {
        for (const [, , reason] of FEATURE_ALLOW_LIST) expect(reason.length).toBeGreaterThan(10);
    });
});
