/** The synced solve history of an account. The shapes follow contract/openapi.yaml. */

export interface HistoryEntry {
    puzzleId: string;
    /** Only for a published puzzle that still exists. */
    title: string | null;
    seconds: number | null;
    solvedAt: string | null;
    updatedAt: string;
}

export interface HistoryPage {
    items: HistoryEntry[];
    nextCursor: string;
}
