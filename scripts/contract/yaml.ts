/** A small YAML writer for the contract files. It handles plain JSON data only: no anchors, no multi-line text. */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const scalar = (v: null | boolean | number | string): string => (typeof v === "string" ? JSON.stringify(v) : String(v));

const isScalar = (v: Json): v is null | boolean | number | string => v === null || typeof v !== "object";

export const toYaml = (value: Json, indent = 0): string => {
    const pad = "  ".repeat(indent);
    if (isScalar(value)) return `${pad}${scalar(value)}\n`;
    if (Array.isArray(value)) {
        if (value.length === 0) return `${pad}[]\n`;
        return value
            .map((item) => {
                if (isScalar(item)) return `${pad}- ${scalar(item)}\n`;
                const inner = toYaml(item, indent + 1);
                return `${pad}- ${inner.slice((indent + 1) * 2)}`;
            })
            .join("");
    }
    const entries = Object.entries(value);
    if (entries.length === 0) return `${pad}{}\n`;
    return entries
        .map(([key, item]) => {
            const k = /^[A-Za-z_][\w-]*$/.test(key) ? key : JSON.stringify(key);
            if (isScalar(item)) return `${pad}${k}: ${scalar(item)}\n`;
            if (Array.isArray(item) ? item.length === 0 : Object.keys(item).length === 0) {
                return `${pad}${k}: ${Array.isArray(item) ? "[]" : "{}"}\n`;
            }
            return `${pad}${k}:\n${toYaml(item, indent + 1)}`;
        })
        .join("");
};
