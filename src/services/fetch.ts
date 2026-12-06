/**
 * The one place that calls fetch for the API. The browser calls /api on its own origin (the Content Security Policy
 * allows nothing else). Every state-changing request carries the custom header that the server needs as CSRF protection.
 * The API is a convenience: callers must handle ApiError and keep working without it.
 */

const BASE = "/api";
const TIMEOUT_MS = 10_000;

/** "offline": no answer at all (network down, API down, timeout). "http": the API answered with an error. */
export class ApiError extends Error {
    readonly kind: "offline" | "http";
    readonly status: number;
    /** A stable code such as username_taken, or "" when the server sent none. */
    readonly code: string;

    constructor(kind: "offline" | "http", status: number, code: string, message: string) {
        super(message);
        this.name = "ApiError";
        this.kind = kind;
        this.status = status;
        this.code = code;
    }
}

export const isOffline = (err: unknown): boolean => err instanceof ApiError && err.kind === "offline";

/** A short message for a toast or an inline line. The server's own text is plain text and safe to show. */
export const describeError = (err: unknown): string => {
    if (err instanceof ApiError) {
        return err.kind === "offline" ? "Cannot reach the server. You are offline, or it is down." : err.message;
    }
    return "Something went wrong.";
};

interface Options {
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
}

export const request = async <T>(method: string, path: string, options: Options = {}): Promise<T> => {
    const headers: Record<string, string> = { ...options.headers };
    if (method !== "GET") headers["X-Requested-With"] = "sudoku";
    if (options.body !== undefined) headers["Content-Type"] = "application/json";

    // One controller for the caller's signal and the timeout. (AbortSignal.any is missing in older browsers.)
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    options.signal?.addEventListener("abort", () => controller.abort(), { once: true });
    const signal = controller.signal;
    let res: Response;
    try {
        res = await fetch(BASE + path, {
            method,
            headers,
            body: options.body === undefined ? undefined : JSON.stringify(options.body),
            credentials: "same-origin",
            signal,
        });
    } catch {
        throw new ApiError("offline", 0, "offline", "Cannot reach the server.");
    } finally {
        clearTimeout(timer);
    }
    // A host without the API (a static deploy) answers the path with its HTML fallback. That is "offline" too.
    const type = res.headers.get("content-type") ?? "";
    if (res.status === 204) return undefined as T;
    if (!type.includes("application/json")) {
        throw new ApiError("offline", res.status, "offline", "The server did not answer with data.");
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    if (!res.ok)
        throw new ApiError("http", res.status, data.code ?? "", data.error ?? `Request failed (${res.status}).`);
    return data as T;
};
