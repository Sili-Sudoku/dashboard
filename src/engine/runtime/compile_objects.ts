/** Checks and styles of the visual objects of a puzzle: styles, safe pictures and colours, and cell references. */

import { type CellId, type Geometry } from "@/engine/runtime/geometry.ts";
import {
    isDefinitionRef,
    PATTERNS,
    type ConstraintSpec,
    type PointRef,
    type VisualObject,
    type VisualStyle,
} from "@/engine/runtime/puzzle.ts";

const STYLE_KEYS: Record<keyof VisualStyle, "string" | "number" | "boolean"> = {
    pattern: "string",
    image: "string",
    stroke: "string",
    fill: "string",
    strokeWidth: "number",
    dashed: "boolean",
    opacity: "number",
    z: "number",
};

/**
 * The look of one constraint instance.
 * `color` changes the color of everything the definition drew (strokes, and fills that are not empty).
 * `style` sets single style properties on top of that.
 * This code does it once, so every definition gets it and does not need to know about it.
 * The definition keeps its default look.
 * A puzzle that needs another look (a whisper line in green, a renban in pastel) sets it on the constraint.
 */
export const restyle = (objects: readonly VisualObject[], spec: ConstraintSpec): readonly VisualObject[] | Error => {
    if (!isDefinitionRef(spec)) return objects;
    const { color, style } = spec as { color?: unknown; style?: unknown };
    if (color === undefined && style === undefined) return objects;

    if (color !== undefined && (typeof color !== "string" || !isSafeColor(color))) {
        return new Error(`"${spec.use}": "color" must be a color string, for example "#2c7a4b" or "var(--cage)"`);
    }
    if (style !== undefined) {
        if (typeof style !== "object" || style === null || Array.isArray(style)) {
            return new Error(`"${spec.use}": "style" must be an object of style properties`);
        }
        for (const [key, value] of Object.entries(style)) {
            const expected = STYLE_KEYS[key as keyof VisualStyle];
            if (!expected) return new Error(`"${spec.use}": unknown style property "${key}"`);
            if (typeof value !== expected) return new Error(`"${spec.use}": style "${key}" must be a ${expected}`);
            if (key === "pattern" && !(PATTERNS as readonly string[]).includes(value as string)) {
                return new Error(`"${spec.use}": style "pattern" must be one of ${PATTERNS.join(", ")}`);
            }
            if (key === "image" && !isSafeImageUrl(value as string)) {
                return new Error(`"${spec.use}": style "image" must be a data:image/ URL or a site-relative URL`);
            }
            if ((key === "stroke" || key === "fill") && !isSafeColor(value as string)) {
                return new Error(
                    `"${spec.use}": style "${key}" must be a color, for example "#2c7a4b" or "var(--cage)"`,
                );
            }
        }
    }

    return objects.map((o) => {
        const base = o.style ?? {};
        const recoloured: VisualStyle =
            typeof color === "string"
                ? {
                      ...base,
                      stroke: color,
                      ...(base.fill !== undefined && base.fill !== "none" ? { fill: color } : {}),
                  }
                : base;
        return { ...o, style: { ...recoloured, ...(style as VisualStyle | undefined) } };
    });
};

/**
 * A picture is an inline data: URL or a path on this site. It is never a URL of another site: a shared puzzle
 * would then tell that site who opens the puzzle (a tracking pixel). It is never a script or a file: URL.
 * An SVG in an image is safe: the browser runs no script in it and loads nothing from it.
 * The path form refuses a backslash and white space or control characters. A browser removes or converts them,
 * so "/\\host/x" or "/<tab>/host/x" would mean "//host/x", a URL of another site.
 */
export const isSafeImageUrl = (url: string): boolean =>
    /^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i.test(url) ||
    (/^\/(?![/\\])\S*$/.test(url) &&
        !url.includes("\\") &&
        [...url].every((c) => c.charCodeAt(0) > 31 && c !== "\x7f"));

/**
 * A color for a stroke or a fill: a hex value, a color name, a color function, or a theme variable.
 * It has no `url(...)`. A paint can point to a file on another site, and the browser then loads it.
 */
export const isSafeColor = (color: string): boolean =>
    /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|var\(--[\w-]+(,[^()]*)?\))$/i.test(
        color.trim(),
    );

const visualCells = (obj: VisualObject): readonly CellId[] => {
    switch (obj.kind) {
        case "path":
        case "region":
        case "cage":
            return obj.cells;
        case "circle":
        case "rect":
        case "text":
            return pointRefCells(obj.at);
        case "line":
        case "polygon":
            return obj.points.flatMap(pointRefCells);
    }
};

const pointRefCells = (ref: PointRef): readonly CellId[] => {
    if (typeof ref === "string") return [ref];
    if ("cell" in ref) return [ref.cell];
    return [];
};

export const validateObjects = (objects: readonly VisualObject[], geometry: Geometry): Error | undefined => {
    for (const obj of objects) {
        const { image, pattern } = obj.style ?? {};
        if (image !== undefined && (typeof image !== "string" || !isSafeImageUrl(image))) {
            return new Error(
                `visual object "${obj.kind}": style "image" must be a data:image/ URL or a site-relative URL`,
            );
        }
        for (const key of ["stroke", "fill"] as const) {
            const value = obj.style?.[key];
            if (value !== undefined && (typeof value !== "string" || !isSafeColor(value))) {
                return new Error(`visual object "${obj.kind}": style "${key}" must be a color, for example "#2c7a4b"`);
            }
        }
        if (pattern !== undefined && !(PATTERNS as readonly string[]).includes(pattern)) {
            return new Error(`visual object "${obj.kind}": style "pattern" must be one of ${PATTERNS.join(", ")}`);
        }
        for (const cell of visualCells(obj)) {
            if (!geometry.has(cell)) {
                return new Error(`visual object "${obj.kind}" references unknown cell "${cell}"`);
            }
        }
    }
    return undefined;
};
