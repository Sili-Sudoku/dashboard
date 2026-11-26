/**
 * The one place that talks to the API. The browser calls /api on its own origin (the Content Security Policy
 * allows nothing else). Every state-changing request carries the custom header that the server needs as CSRF protection.
 * The API is a convenience: callers must handle ApiError and keep working without it.
 */
import type {
    Comment,
    HistoryEntry,
    HistoryPage,
    Profile,
    CommentPage,
    RatingSummary,
    SolveStats,
    PublishResult,
    PuzzlePage,
    PuzzleResponse,
    User,
} from "@/api/types.ts";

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

// --- import -----------------------------------------------------------------

/** The scl data of a short sudokupad.app link. The server fetches it, because the browser cannot (no CORS headers). */
export const fetchSudokuPad = (id: string): Promise<{ data: string }> =>
    request("GET", `/v1/sudokupad?id=${encodeURIComponent(id)}`);

// --- accounts ---------------------------------------------------------------

export const signUp = (username: string, password: string, email: string): Promise<{ user: User }> =>
    request("POST", "/v1/accounts", { body: { username, password, ...(email ? { email } : {}) } });

export const logIn = (username: string, password: string): Promise<{ user: User }> =>
    request("POST", "/v1/sessions", { body: { username, password } });

export const logOut = (): Promise<void> => request("DELETE", "/v1/sessions/current");

export const getMe = (): Promise<{ user: User }> => request("GET", "/v1/me");

export const deleteMe = (password: string, puzzles: "keep" | "delete"): Promise<void> =>
    request("DELETE", "/v1/me", { body: { password, puzzles } });

// --- puzzles ----------------------------------------------------------------

export const publishPuzzle = (puzzle: unknown): Promise<PublishResult> =>
    request("POST", "/v1/puzzles", { body: puzzle });

export const getPublished = (id: string, signal?: AbortSignal): Promise<PuzzleResponse> =>
    request("GET", `/v1/puzzles/${encodeURIComponent(id)}`, { signal });

export interface ListQuery {
    author?: string;
    tag?: string;
    variant?: string;
    difficulty?: string;
    sort?: "newest" | "top";
    cursor?: string;
    limit?: number;
}

export const listPublished = (query: ListQuery = {}, signal?: AbortSignal): Promise<PuzzlePage> => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query))
        if (value !== undefined && value !== "") params.set(key, String(value));
    const qs = params.toString();
    return request("GET", `/v1/puzzles${qs ? `?${qs}` : ""}`, { signal });
};

export const claimPuzzle = (id: string, deleteToken: string): Promise<void> =>
    request("PUT", `/v1/puzzles/${encodeURIComponent(id)}/owner`, { headers: { "X-Delete-Token": deleteToken } });

export const reportPuzzle = (id: string): Promise<void> =>
    request("POST", `/v1/puzzles/${encodeURIComponent(id)}/report`);

export const deletePublished = (id: string, deleteToken?: string): Promise<void> =>
    request("DELETE", `/v1/puzzles/${encodeURIComponent(id)}`, {
        headers: deleteToken ? { "X-Delete-Token": deleteToken } : {},
    });

const puzzlePath = (id: string, tail: string) => `/v1/puzzles/${encodeURIComponent(id)}/${tail}`;

export const getRatings = (id: string, signal?: AbortSignal): Promise<RatingSummary> =>
    request("GET", puzzlePath(id, "ratings"), { signal });

/** 0 means "not given". Both 0 removes the rating. */
export const putRating = (id: string, stars: number, difficulty: number): Promise<RatingSummary> =>
    request("PUT", puzzlePath(id, "ratings"), { body: { stars, difficulty } });

export const listComments = (id: string, cursor = "", signal?: AbortSignal): Promise<CommentPage> =>
    request("GET", `${puzzlePath(id, "comments")}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { signal });

export const postComment = (id: string, text: string): Promise<Comment> =>
    request("POST", puzzlePath(id, "comments"), { body: { text } });

export const deleteComment = (commentId: number): Promise<void> => request("DELETE", `/v1/comments/${commentId}`);

export const reportComment = (commentId: number): Promise<void> => request("POST", `/v1/comments/${commentId}/report`);

export const getSolveStats = (id: string, signal?: AbortSignal): Promise<SolveStats> =>
    request("GET", puzzlePath(id, "stats"), { signal });

export const putHistory = (puzzleId: string, seconds: number, solvedAt?: string): Promise<HistoryEntry> =>
    request("PUT", `/v1/me/history/${encodeURIComponent(puzzleId)}`, { body: { seconds, solvedAt } });

export const listHistory = (cursor = "", signal?: AbortSignal): Promise<HistoryPage> =>
    request("GET", `/v1/me/history?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal });

export const deleteHistory = (): Promise<void> => request("DELETE", "/v1/me/history");

export const getProfile = (name: string, signal?: AbortSignal): Promise<Profile> =>
    request("GET", `/v1/users/${encodeURIComponent(name)}`, { signal });

export const follow = (name: string): Promise<void> => request("POST", `/v1/users/${encodeURIComponent(name)}/follow`);

export const unfollow = (name: string): Promise<void> =>
    request("DELETE", `/v1/users/${encodeURIComponent(name)}/follow`);

export const setBio = (bio: string): Promise<{ user: User }> => request("PATCH", "/v1/me", { body: { bio } });

/** Puzzles of the creators you follow. */
export const getFeed = (cursor = "", limit = 12, signal?: AbortSignal): Promise<PuzzlePage> =>
    request("GET", `/v1/me/feed?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal });
