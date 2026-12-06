/** Published puzzles, and the SudokuPad link proxy. Publish, read, list, claim, report, delete. */
import type { PublishResult, PuzzlePage, PuzzleResponse } from "@/model/puzzle.ts";
import { request } from "@/services/fetch.ts";

/** The scl data of a short sudokupad.app link. The server fetches it, because the browser cannot (no CORS headers). */
export const fetchSudokuPad = (id: string): Promise<{ data: string }> =>
    request("GET", `/v1/sudokupad?id=${encodeURIComponent(id)}`);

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
