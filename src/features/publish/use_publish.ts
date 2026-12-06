import { useCallback, useEffect, useRef, useState } from "react";

import { describeError, isOffline } from "@/services/fetch.ts";
import * as puzzlesApi from "@/services/puzzles.ts";
import type { Verdict } from "@/model/puzzle.ts";
import type { PuzzleDefinition } from "@/runtime/puzzle.ts";
import { saveToken } from "@/features/publish/delete_tokens.ts";

export type PublishState =
    | { step: "idle" }
    | { step: "sending" }
    /** Stored and waiting for the engine check. */
    | { step: "pending"; id: string }
    | { step: "published"; id: string; deleteToken?: string; warnings: string[] }
    | { step: "rejected"; id: string; errors: string[] }
    /** The server could not be reached, or refused the request. */
    | { step: "failed"; message: string; offline: boolean };

const POLL_MS = 1500;
const MAX_POLLS = 40;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const reasons = (verdict: Verdict | null | undefined): string[] =>
    verdict?.errors?.length ? verdict.errors : ["The puzzle was not accepted."];

/** Publishing is asynchronous on the server: the puzzle is pending until the engine has checked it. */
export function usePublish() {
    const [state, setState] = useState<PublishState>({ step: "idle" });
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
        };
    }, []);

    const publish = useCallback(async (definition: PuzzleDefinition) => {
        const set = (next: PublishState) => {
            if (alive.current) setState(next);
        };
        set({ step: "sending" });
        try {
            const sent = await puzzlesApi.publishPuzzle(definition);
            if (sent.deleteToken) saveToken(sent.id, sent.deleteToken);
            set({ step: "pending", id: sent.id });
            for (let i = 0; i < MAX_POLLS && alive.current; i++) {
                await sleep(POLL_MS);
                const got = await puzzlesApi.getPublished(sent.id);
                if (got.status === "published") {
                    set({
                        step: "published",
                        id: sent.id,
                        deleteToken: sent.deleteToken,
                        warnings: got.warnings ?? [],
                    });
                    return;
                }
                if (got.status === "rejected") {
                    set({ step: "rejected", id: sent.id, errors: reasons(got.verdict) });
                    return;
                }
            }
            set({
                step: "failed",
                offline: false,
                message: "The check is taking long. The puzzle is stored; it will appear in Browse when it passes.",
            });
        } catch (err) {
            set({ step: "failed", offline: isOffline(err), message: describeError(err) });
        }
    }, []);

    const reset = useCallback(() => setState({ step: "idle" }), []);
    return { state, publish, reset };
}
