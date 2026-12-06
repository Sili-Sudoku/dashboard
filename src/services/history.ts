/** The synced solve history of an account. */
import type { HistoryEntry, HistoryPage } from "@/model/history.ts";
import { request } from "@/services/fetch.ts";

export const putHistory = (puzzleId: string, seconds: number, solvedAt?: string): Promise<HistoryEntry> =>
    request("PUT", `/v1/me/history/${encodeURIComponent(puzzleId)}`, { body: { seconds, solvedAt } });

export const listHistory = (cursor = "", signal?: AbortSignal): Promise<HistoryPage> =>
    request("GET", `/v1/me/history?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal });

export const deleteHistory = (): Promise<void> => request("DELETE", "/v1/me/history");
