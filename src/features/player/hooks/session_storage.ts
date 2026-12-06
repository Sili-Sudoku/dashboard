import { sanitizePen } from "@/engine/runtime/pen.ts";
import { PROGRESS_FORMAT, PEN_FORMAT, STATS_FORMAT, decodeSaved, encodeSaved } from "@/engine/runtime/saved.ts";
import {
    PuzzleSession,
    penStorageKey,
    progressStorageKey,
    statsStorageKey,
    type ProgressSnapshot,
    type PuzzleStats,
} from "@/engine/runtime/session.ts";

/** The progress, the pen layer, and the stats of a puzzle in the local storage of the browser. */
export const readProgress = (id: string): ProgressSnapshot | undefined => {
    try {
        const raw = localStorage.getItem(progressStorageKey(id));
        return raw ? (decodeSaved(raw, PROGRESS_FORMAT) as ProgressSnapshot | undefined) : undefined;
    } catch {
        return undefined;
    }
};

export const writeProgress = (id: string, snapshot: ProgressSnapshot): void => {
    try {
        localStorage.setItem(progressStorageKey(id), encodeSaved(snapshot, PROGRESS_FORMAT));
    } catch {
        // Storage is not available (for example private mode). Progress is not persisted.
    }
};

export const readPen = (id: string) => {
    try {
        const raw = localStorage.getItem(penStorageKey(id));
        return raw ? sanitizePen(decodeSaved(raw, PEN_FORMAT)) : undefined;
    } catch {
        return undefined;
    }
};

export const writePen = (id: string, pen: ReturnType<PuzzleSession["toPen"]>): void => {
    try {
        if (pen.segments.length === 0 && Object.keys(pen.marks).length === 0)
            localStorage.removeItem(penStorageKey(id));
        else localStorage.setItem(penStorageKey(id), encodeSaved(pen, PEN_FORMAT));
    } catch {
        // Storage is not available. The pen layer is not persisted.
    }
};

export const readStats = (id: string): PuzzleStats | undefined => {
    try {
        const raw = localStorage.getItem(statsStorageKey(id));
        return raw ? (decodeSaved(raw, STATS_FORMAT) as PuzzleStats | undefined) : undefined;
    } catch {
        return undefined;
    }
};

export const writeStats = (id: string, stats: PuzzleStats): void => {
    try {
        // The ticking timer writes often and does not know the date, so keep the one that is stored.
        const solvedAt = "solvedAt" in stats ? stats.solvedAt : readStats(id)?.solvedAt;
        localStorage.setItem(statsStorageKey(id), encodeSaved({ ...stats, solvedAt }, STATS_FORMAT));
    } catch {
        // Storage is not available. Stats are not persisted.
    }
};
