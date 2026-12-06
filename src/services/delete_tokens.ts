/**
 * The delete tokens of puzzles that this browser published while signed out. The server shows a token once.
 * Keeping it here lets the owner delete the puzzle later, or attach it to an account after signing in.
 * A token is a secret: it is never sent anywhere except in the header of a delete or claim request.
 */
import { TOKENS_FORMAT, decodeSaved, encodeSaved } from "@/engine/runtime/saved.ts";

const KEY = "cpr:delete-tokens";

export const readTokens = (): Readonly<Record<string, string>> => {
    try {
        const raw = localStorage.getItem(KEY);
        const data = raw ? decodeSaved(raw, TOKENS_FORMAT) : undefined;
        if (typeof data !== "object" || data === null) return {};
        const tokens: Record<string, string> = {};
        for (const [id, value] of Object.entries(data)) if (typeof value === "string") tokens[id] = value;
        return tokens;
    } catch {
        return {};
    }
};

const write = (tokens: Record<string, string>): void => {
    try {
        localStorage.setItem(KEY, encodeSaved(tokens, TOKENS_FORMAT));
    } catch {
        // Storage can be full or blocked. The token was shown once on the screen as well.
    }
};

export const saveToken = (id: string, token: string): void => write({ ...readTokens(), [id]: token });

export const forgetToken = (id: string): void => {
    write(Object.fromEntries(Object.entries(readTokens()).filter(([key]) => key !== id)));
};
