/**
 * The seam between the player and where puzzles come from (docs/ARCHITECTURE.md, section 7).
 * A ref is one of: the id of a bundled puzzle, a `/p/<blob>` link that holds the whole puzzle, or the id of a puzzle
 * on the server. The first two never touch the network. Only an id that looks like a server id is fetched,
 * and only after the local lookup has failed.
 */
import { useEffect, useMemo, useState } from "react";

import { ApiError, describeError, isOffline } from "@/services/fetch.ts";
import * as puzzlesApi from "@/services/puzzles.ts";
import { looksPublished } from "@/helpers/ids.ts";
import type { PuzzleResponse, PuzzleSummary } from "@/model/puzzle.ts";
import { definitions } from "@/engine/definitions/index.ts";
import { getImported } from "@/services/imported_library.ts";
import { getPuzzle } from "@/engine/puzzles/index.ts";
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import type { CompiledPuzzle, PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { decodePuzzle, parsePuzzle } from "@/engine/runtime/serialization.ts";

export interface Remote {
    id: string;
    mine: boolean;
    summary?: PuzzleSummary;
    warnings: string[];
}

/** Why a puzzle cannot be shown. "invalid" is a damaged link or a puzzle the app cannot read. */
export type Problem = "invalid" | "notfound" | "offline" | "rejected" | "failed";

export interface Resolved {
    loading?: boolean;
    /** The server has the puzzle but the engine check is not done. The hook asks again by itself. */
    pending?: boolean;
    definition?: PuzzleDefinition;
    compiled?: CompiledPuzzle;
    problem?: Problem;
    error?: string;
    remote?: Remote;
}

const compileDefinition = (definition: PuzzleDefinition): Resolved => {
    const compiled = compilePuzzle(definition, definitions);
    if (compiled instanceof Error) return { definition, problem: "invalid", error: compiled.message };
    return { definition, compiled };
};

/** A SudokuPad import lives in this browser only. It is never looked up on the server or in a link. */
const resolveImported = (ref: string | undefined): Resolved => {
    const definition = ref ? getImported(ref) : undefined;
    return definition ? compileDefinition(definition) : { problem: "notfound" };
};

const resolveLocal = (ref: string | undefined): Resolved => {
    if (!ref) return { problem: "invalid", error: "The URL has no puzzle reference." };
    const definition = getPuzzle(ref) ?? decodePuzzle(ref);
    if (definition instanceof Error) return { problem: "invalid", error: definition.message };
    return compileDefinition(definition);
};

const fromServer = (ref: string, res: PuzzleResponse): Resolved => {
    const remote: Remote = { id: ref, mine: res.mine, summary: res.summary, warnings: res.warnings ?? [] };
    if (res.status === "pending") return { pending: true, remote };
    if (res.status === "rejected") {
        return { problem: "rejected", error: (res.verdict?.errors ?? []).join(" "), remote };
    }
    const parsed = parsePuzzle(res.puzzle);
    if (parsed instanceof Error) return { problem: "invalid", error: parsed.message, remote };
    // The same puzzle can be bundled too. Progress is kept per puzzle id, so the server copy gets its own.
    const definition = { ...parsed, metadata: { ...parsed.metadata, id: `pub-${ref}` } };
    return { ...compileDefinition(definition), remote };
};

type Fetched = { ref: string; res: PuzzleResponse } | { ref: string; err: unknown };

const POLL_MS = 2000;

export function useResolvedPuzzle(ref: string | undefined, imported = false): Resolved {
    const local = useMemo(() => (imported ? resolveImported(ref) : resolveLocal(ref)), [ref, imported]);
    const remoteRef = !imported && ref && local.problem && looksPublished(ref) ? ref : undefined;
    const [fetched, setFetched] = useState<Fetched>();
    const [round, setRound] = useState(0);

    useEffect(() => {
        if (!remoteRef) return;
        const abort = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        puzzlesApi.getPublished(remoteRef, abort.signal).then(
            (res) => {
                setFetched({ ref: remoteRef, res });
                if (res.status === "pending") timer = setTimeout(() => setRound((n) => n + 1), POLL_MS);
            },
            (err: unknown) => {
                if (!abort.signal.aborted) setFetched({ ref: remoteRef, err });
            },
        );
        return () => {
            abort.abort();
            clearTimeout(timer);
        };
    }, [remoteRef, round]);

    return useMemo(() => {
        if (!remoteRef) return local;
        if (!fetched || fetched.ref !== remoteRef) return { loading: true };
        if ("err" in fetched) {
            const err = fetched.err;
            if (isOffline(err)) return { problem: "offline", error: describeError(err) };
            if (err instanceof ApiError && err.status === 404) return { problem: "notfound", error: err.message };
            return { problem: "failed", error: describeError(err) };
        }
        return fromServer(remoteRef, fetched.res);
    }, [local, remoteRef, fetched]);
}
