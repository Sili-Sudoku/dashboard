/**
 * Opt-in sync of solve times. The browser stays the source of truth: a solve is always saved in localStorage first.
 * Sync copies the best time of each puzzle to the server, and brings back times from other devices.
 * The server keeps the lower time, so repeating a sync is safe.
 */
import * as historyApi from "@/services/history.ts";
import { looksPublished } from "@/helpers/ids.ts";
import { STATS_FORMAT, decodeSaved, encodeSaved } from "@/engine/runtime/saved.ts";
import { statsStorageKey, type PuzzleStats } from "@/engine/runtime/session_types.ts";

/** A window event after a sync run finished, so an open History page can show the new rows. */
export const SYNCED_EVENT = "cpr:history-synced";

const PREFIX = statsStorageKey("");
const MAX_PAGES = 20;

/** The id that the server knows: a bundled id as it is, a published puzzle without the "pub-" prefix. */
const PUBLISHED = "pub-";

export const toRemoteId = (localId: string): string => (localId.startsWith(PUBLISHED) ? localId.slice(4) : localId);

export const toLocalId = (remoteId: string): string => (looksPublished(remoteId) ? PUBLISHED + remoteId : remoteId);

const readStats = (localId: string): PuzzleStats | undefined => {
    try {
        const raw = localStorage.getItem(statsStorageKey(localId));
        const data = raw ? decodeSaved(raw, STATS_FORMAT) : undefined;
        return typeof data === "object" && data !== null ? (data as PuzzleStats) : undefined;
    } catch {
        return undefined;
    }
};

interface LocalSolve {
    remoteId: string;
    seconds: number;
    solvedAt?: string;
}

/** Every puzzle with a finished solve on this device, if the id is one that the server can hold. */
export const localSolves = (isKnown: (remoteId: string) => boolean): LocalSolve[] => {
    const out: LocalSolve[] = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key?.startsWith(PREFIX)) continue;
            const localId = key.slice(PREFIX.length);
            const best = readStats(localId)?.bestElapsedMs;
            const remoteId = toRemoteId(localId);
            if (best === undefined || !Number.isFinite(best) || !isKnown(remoteId)) continue;
            const solvedAt = readStats(localId)?.solvedAt;
            out.push({
                remoteId,
                seconds: Math.min(8_640_000, Math.max(1, Math.round(best / 1000))),
                solvedAt: solvedAt ? new Date(solvedAt).toISOString() : undefined,
            });
        }
    } catch {
        // Storage is not readable: there is nothing to send.
    }
    return out;
};

/** Ids the server accepts that are not bundled puzzles: published puzzles. Bundled ids come from the registry. */
export const loadKnown = async (): Promise<(remoteId: string) => boolean> => {
    const { getPuzzle } = await import("@/engine/puzzles/index.ts");
    return (remoteId) => looksPublished(remoteId) || getPuzzle(remoteId) !== undefined;
};

/** Write a time from the server into the local stats if it is better than the local one or there is none. */
const keepRemote = (localId: string, entry: { seconds: number | null; solvedAt: string | null }): void => {
    if (entry.seconds === null) return;
    const ms = entry.seconds * 1000;
    const local = readStats(localId);
    if (local?.bestElapsedMs !== undefined && local.bestElapsedMs <= ms) return;
    const stats: PuzzleStats = {
        elapsedMs: local?.elapsedMs ?? 0,
        bestElapsedMs: ms,
        solvedAt: entry.solvedAt ? Date.parse(entry.solvedAt) : undefined,
    };
    try {
        localStorage.setItem(statsStorageKey(localId), encodeSaved(stats, STATS_FORMAT));
    } catch {
        // Storage is full or blocked. The server still has the time.
    }
};

/** What was sent in this page session, so a later sync sends only what is new. */
const sent = new Map<string, number>();
export const forgetSent = (): void => sent.clear();

/** Send new local times. Throws on the first failure; the caller retries later. */
export const push = async (): Promise<void> => {
    const known = await loadKnown();
    for (const s of localSolves(known)) {
        if (sent.get(s.remoteId) === s.seconds) continue;
        await historyApi.putHistory(s.remoteId, s.seconds, s.solvedAt);
        sent.set(s.remoteId, s.seconds);
    }
};

/** Bring back the server's times. Used once after sign-in or after the setting is turned on. */
export const pull = async (): Promise<void> => {
    let cursor = "";
    for (let page = 0; page < MAX_PAGES; page++) {
        const res = await historyApi.listHistory(cursor);
        for (const e of res.items) {
            keepRemote(toLocalId(e.puzzleId), e);
            if (e.seconds !== null) sent.set(e.puzzleId, e.seconds);
        }
        if (!res.nextCursor) return;
        cursor = res.nextCursor;
    }
};
