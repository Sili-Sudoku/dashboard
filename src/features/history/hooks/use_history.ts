import { useEffect, useState } from "react";

import { describeError, isOffline } from "@/services/fetch.ts";
import * as historyApi from "@/services/history.ts";
import type { HistoryEntry } from "@/model/history.ts";
import { toast } from "@/components/ui/toast/toast.ts";

import { SYNCED_EVENT } from "../sync.ts";

export type State =
    | { status: "loading" }
    | { status: "offline" }
    | { status: "error"; message: string }
    | { status: "ready"; items: HistoryEntry[]; next: string; titles: Record<string, string> };

/** Bundled puzzles have no title on the server, so the app looks it up in its own list. */
const withLocalTitles = async (items: HistoryEntry[]): Promise<Record<string, string>> => {
    const { getPuzzle } = await import("@/engine/puzzles/index.ts");
    const titles: Record<string, string> = {};
    for (const e of items) {
        const title = e.title ?? getPuzzle(e.puzzleId)?.metadata.title;
        if (title) titles[e.puzzleId] = title;
    }
    return titles;
};

/** The synced solve times of the signed-in user, with the actions to load more rows and to delete them all. */
export function useHistory(signedIn: boolean) {
    const [state, setState] = useState<State>({ status: "loading" });
    const [round, setRound] = useState(0);

    // A sync that finishes while this page is open brings new rows: ask again.
    useEffect(() => {
        const again = () => setRound((n) => n + 1);
        window.addEventListener(SYNCED_EVENT, again);
        return () => window.removeEventListener(SYNCED_EVENT, again);
    }, []);

    useEffect(() => {
        if (!signedIn) return;
        const abort = new AbortController();
        historyApi
            .listHistory("", abort.signal)
            .then(async (page) => ({ page, titles: await withLocalTitles(page.items) }))
            .then(
                ({ page, titles }) => setState({ status: "ready", items: page.items, next: page.nextCursor, titles }),
                (err: unknown) => {
                    if (abort.signal.aborted) return;
                    setState(isOffline(err) ? { status: "offline" } : { status: "error", message: describeError(err) });
                },
            );
        return () => abort.abort();
    }, [signedIn, round]);

    const more = () => {
        if (state.status !== "ready") return;
        const from = state;
        historyApi
            .listHistory(from.next)
            .then(async (page) => ({ page, titles: await withLocalTitles(page.items) }))
            .then(
                ({ page, titles }) =>
                    setState({
                        status: "ready",
                        items: [...from.items, ...page.items],
                        next: page.nextCursor,
                        titles: { ...from.titles, ...titles },
                    }),
                (err: unknown) => toast(describeError(err), { kind: "error", key: "history" }),
            );
    };

    const wipe = () => {
        historyApi.deleteHistory().then(
            () => {
                setState({ status: "ready", items: [], next: "", titles: {} });
                toast("Your synced history is deleted. The times on this device stay.", {
                    kind: "success",
                    key: "history",
                });
            },
            (err: unknown) => toast(describeError(err), { kind: "error", key: "history" }),
        );
    };

    return { state, more, wipe };
}
