import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";

import { describeError, isOffline } from "@/services/fetch.ts";
import * as historyApi from "@/services/history.ts";
import type { HistoryEntry } from "@/model/history.ts";
import { useAuth } from "@/hooks/auth.ts";
import ConfirmDialog from "@/components/ui/confirm-dialog/index.tsx";
import { usePageHeader } from "@/hooks/page_header.ts";
import { toast } from "@/components/ui/toast/toast.ts";
import { useSettings } from "@/hooks/use_settings.ts";

import { SYNCED_EVENT } from "./sync.ts";
import "./style.css";
import Button from "@/components/ui/button/index.tsx";

type State =
    | { status: "loading" }
    | { status: "offline" }
    | { status: "error"; message: string }
    | { status: "ready"; items: HistoryEntry[]; next: string; titles: Record<string, string> };

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Bundled puzzles have no title on the server, so the app looks it up in its own list. */
const withLocalTitles = async (items: HistoryEntry[]): Promise<Record<string, string>> => {
    const { getPuzzle } = await import("@/puzzles/index.ts");
    const titles: Record<string, string> = {};
    for (const e of items) {
        const title = e.title ?? getPuzzle(e.puzzleId)?.metadata.title;
        if (title) titles[e.puzzleId] = title;
    }
    return titles;
};

/** The solve times that the user chose to sync. Signed-in only. */
export default function HistoryPage() {
    const { status, offline } = useAuth();
    const [settings, setSetting] = useSettings();
    const [state, setState] = useState<State>({ status: "loading" });
    const [asking, setAsking] = useState(false);
    const [round, setRound] = useState(0);
    usePageHeader("My history");
    const signedIn = status === "signed-in";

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

    if (status === "checking") return null;
    if (!signedIn && offline) {
        return (
            <div className="history-page">
                <h1>My history</h1>
                <p role="status">Cannot reach the server, so your history cannot be shown. Try again later.</p>
            </div>
        );
    }
    if (!signedIn) return <Navigate to="/login" state={{ from: "/history" }} replace />;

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
        setAsking(false);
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

    return (
        <div className="history-page">
            <h1>My history</h1>
            <p>
                {settings.syncHistory
                    ? "Your solve times are synced to your account."
                    : "Sync is off, so only the times already on the server are shown."}{" "}
                Your times always stay in this browser too.
            </p>
            {!settings.syncHistory && (
                <p>
                    <Button size="sm" type="button" onClick={() => setSetting("syncHistory", true)}>
                        Turn on sync
                    </Button>
                </p>
            )}

            {state.status === "loading" && <p role="status">Loading…</p>}
            {state.status === "offline" && <p role="status">Cannot reach the server. Try again later.</p>}
            {state.status === "error" && <p role="alert">The server could not show your history: {state.message}</p>}

            {state.status === "ready" && state.items.length === 0 && (
                <p role="status">
                    Nothing here yet. Solve a puzzle with sync on, and its time shows up here.{" "}
                    <Link to="/puzzles">Browse puzzles</Link>
                </p>
            )}

            {state.status === "ready" && state.items.length > 0 && (
                <>
                    <table className="history-table">
                        <thead>
                            <tr>
                                <th>Puzzle</th>
                                <th>Best time</th>
                                <th>Solved</th>
                            </tr>
                        </thead>
                        <tbody>
                            {state.items.map((e) => (
                                <tr key={e.puzzleId}>
                                    <td>
                                        <Link to={`/p/${e.puzzleId}`}>{state.titles[e.puzzleId] ?? e.puzzleId}</Link>
                                    </td>
                                    <td>{e.seconds === null ? "" : clock(e.seconds)}</td>
                                    <td>{e.solvedAt ? new Date(e.solvedAt).toLocaleDateString() : ""}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {state.next && (
                        <Button size="sm" type="button" onClick={more}>
                            Show more
                        </Button>
                    )}
                    <p>
                        <Button size="sm" type="button" onClick={() => setAsking(true)}>
                            Delete my synced history
                        </Button>
                    </p>
                </>
            )}

            {asking && (
                <ConfirmDialog
                    title="Delete your synced history?"
                    confirmLabel="Delete"
                    onCancel={() => setAsking(false)}
                    onConfirm={wipe}
                >
                    <p>
                        This removes your solve times from the server. The times in this browser stay. If sync is on,
                        the next page load sends them again, so turn sync off in Settings first.
                    </p>
                </ConfirmDialog>
            )}
        </div>
    );
}
