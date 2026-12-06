import { decompressFromBase64 } from "lz-string";
import { LIMITS } from "@/engine/runtime/serialization.ts";

export const SCL_INPUT_CHARS = 150_000;

// --- reading the input -----------------------------------------------------

// A short id is one path segment (`yq7ne5npni`) or a collection and an id (`adventure/1356-jk`). Keep in step with the dev proxy.
export const SHORT_ID = "[A-Za-z0-9_-]{4,40}(?:/[A-Za-z0-9_-]{2,40})?";
export const LINK = new RegExp(`^(?:https?://)?(?:www\\.)?sudokupad\\.app/(${SHORT_ID})(?:[/?#].*)?$`);
export const BARE_ID = new RegExp(`^${SHORT_ID}$`);

/** The short id of a sudokupad.app link (or a bare id), or undefined if the text is not one. */
export const extractSudokuPadId = (text: string): string | undefined => {
    const t = text.trim();
    const fromLink = LINK.exec(t);
    const id = fromLink ? fromLink[1] : BARE_ID.test(t) ? t : undefined;
    return id && !id.startsWith("scl") ? id : undefined;
};

export const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);

/** The JSON of an scl payload: the text `scl...`, a sudokupad.app link with the data in it, or the decoded JSON. */
// SudokuPad abbreviates a big puzzle (PuzzleZipper): short property names, bare keys, `{}` left out, `t`/`f`, short
// colours. This undoes that and gives plain JSON text.
export const ZIPPED_PROPS: Readonly<Record<string, string>> = {
    c: "color",
    ca: "cages",
    ct: "center",
    c1: "borderColor",
    c2: "backgroundColor",
    ce: "cells",
    cs: "cellSize",
    a: "arrows",
    o: "overlays",
    u: "underlays",
    w: "width",
    h: "height",
    v: "value",
    vd: "videos",
    l: "lines",
    r: "rounded",
    re: "regions",
    fs: "fontSize",
    th: "thickness",
    hl: "headLength",
    wp: "wayPoints",
    t: "title",
    te: "text",
    d: "duration",
    d2: "d",
};

export const renameProps = (o: unknown): unknown => {
    if (Array.isArray(o)) return o.map(renameProps);
    if (!isRecord(o)) return typeof o === "string" && /^[0-9a-fA-F]{6}$/.test(o) ? `#${o}` : o;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(o)) out[ZIPPED_PROPS[key] ?? key] = renameProps(value);
    return out;
};

export const unzipScl = (zipped: string): string => {
    let text = zipped;
    if (!text.includes('"'))
        text = text
            .replace(/\\'/g, "\u2019")
            .replace(/'/g, '"')
            .replace(/\u2019/g, "'");
    // Keep the strings out of the way of the rewrites below.
    const strings: string[] = [];
    text = text
        .split(/("(?:[^"]|\\"\])*")/)
        .map((part, i) => {
            if (i % 2 === 0) return part;
            strings.push(part);
            return `"__{S${strings.length - 1}}__"`;
        })
        .join("");
    text = text
        .replace(/([,{[])([a-zA-Z0-9]+):/g, '$1"$2":')
        .replace(/([,{[])(?=[,}\]])/g, "$1_")
        .replace(/{_}/g, "{}")
        .replace(/([,{[])_/g, "$1{}")
        .replace(/(:)f([,}\]])/g, "$1false$2")
        .replace(/(:)t([,}\]])/g, "$1true$2")
        .replace(/(:)#0([,}\]])/g, '$1"#000000"$2')
        .replace(/(:)#F([,}\]])/g, '$1"#FFFFFF"$2')
        .replace(/(:)([0-9a-fA-F]{6})([,}\]])/g, '$1"#$2"$3')
        .replace(/"__{S([0-9]+)}__"/g, (_, i: string) => strings[Number(i)] ?? "");
    return JSON.stringify(renameProps(JSON.parse(text)));
};

export const readScl = (input: unknown): Record<string, unknown> | Error => {
    if (isRecord(input)) return input;
    if (typeof input !== "string") return new Error("expected SudokuPad data (text or JSON)");
    let text = input.trim();
    const link = /sudokupad\.app\/(scl[^\s?#]+)/.exec(text);
    if (link) text = link[1];
    if (text.startsWith("{")) {
        try {
            const parsed: unknown = JSON.parse(text);
            return isRecord(parsed) ? parsed : new Error("the SudokuPad JSON is not an object");
        } catch (err) {
            return new Error(`invalid SudokuPad JSON: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    if (!text.startsWith("scl")) return new Error("not SudokuPad data: expected text that starts with 'scl'");
    if (text.length > SCL_INPUT_CHARS) return new Error("the SudokuPad data is too long");
    let json: string | null = null;
    try {
        json = decompressFromBase64(text.slice(3));
    } catch {
        json = null;
    }
    if (!json) return new Error("cannot unpack the SudokuPad data");
    if (json.length > LIMITS.jsonChars) return new Error("the SudokuPad data is too large when unpacked");
    try {
        let parsed: unknown;
        try {
            parsed = JSON.parse(json);
        } catch {
            parsed = JSON.parse(unzipScl(json));
        }
        return isRecord(parsed) ? parsed : new Error("the SudokuPad data is not an object");
    } catch {
        return new Error("the SudokuPad data is not valid JSON");
    }
};
