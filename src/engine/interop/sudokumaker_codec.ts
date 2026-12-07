/** The share-link payload of SudokuMaker: base64url, raw deflate, and the old lz-string form. */

import { Inflate, deflateRaw } from "pako";
import { decompressFromEncodedURIComponent } from "lz-string";

import { LIMITS } from "@/engine/runtime/serialization.ts";
import type { SudokuMakerExport } from "@/engine/interop/sudokumaker_types.ts";

const fromBase64Url = (value: string): Uint8Array => {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
};

const toBase64Url = (bytes: Uint8Array): string => {
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** SudokuMaker shares a puzzle as `?puzzle=<payload>`.
 *  Like the share-link extraction of the f-puzzles adapter, this code deliberately does not use `URLSearchParams`.
 *  The reason is the same: the payload has literal unencoded base64 characters. */
export const extractSharePayload = (text: string): string => {
    const m = /[?&]puzzle=([^&#]+)/.exec(text);
    return m ? m[1] : text;
};

/** Raw-inflate with a limit on the output. The inflater gives the output in chunks, so a bomb stops at the limit. */
const inflateLimited = (bytes: Uint8Array): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    const inflater = new Inflate({ raw: true });
    inflater.onData = (chunk: Uint8Array) => {
        total += chunk.length;
        if (total > LIMITS.inflatedBytes) throw new Error("the data is too large when unpacked");
        chunks.push(chunk);
    };
    inflater.push(bytes, true);
    if (inflater.err) throw new Error(inflater.msg || "invalid compressed data");
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
        out.set(chunk, at);
        at += chunk.length;
    }
    return out;
};

export const decodePayload = (payload: string): string | Error => {
    if (payload.startsWith("D")) {
        if (payload.length > LIMITS.encodedChars) return new Error("the SudokuMaker data is too long");
        try {
            const bytes = fromBase64Url(payload.slice(1));
            return new TextDecoder().decode(inflateLimited(bytes));
        } catch (err) {
            return new Error(
                `cannot inflate the SudokuMaker data:  ${err instanceof Error ? err.message : String(err)}`,
            );
        }
    }
    if (payload.startsWith("N")) {
        if (payload.length > LIMITS.lzInputChars) return new Error("the old (lz-string) SudokuMaker data is too long");
        const decompressed = decompressFromEncodedURIComponent(payload.slice(1));
        if (!decompressed) return new Error("cannot decode the old (lz-string) SudokuMaker data");
        return decompressed;
    }
    return new Error(`unknown SudokuMaker data prefix "${payload[0] ?? ""}"`);
};

/** The inverse of the share-link decoding in the "D" branch of `importSudokuMaker`.
 *  It uses raw-deflate via `pako` and base64url encoding, and puts the result in `?puzzle=`.
 *  It always writes the current ("D"-prefixed, non-legacy) format. */
export const encodeSudokuMakerShareLink = (data: SudokuMakerExport): string =>
    `https://sudokumaker.app/?puzzle=D${toBase64Url(deflateRaw(new TextEncoder().encode(JSON.stringify(data))))}`;
