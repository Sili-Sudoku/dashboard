import { useState } from "react";
import { Link, Navigate } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import ConfirmDialog from "@/components/ui/confirm-dialog/index.tsx";
import { usePageHeader } from "@/hooks/page_header.ts";
import { useSettings } from "@/hooks/use_settings.ts";

import "./style.css";
import Button from "@/components/ui/button/index.tsx";
import HistoryTable from "./components/history-table";
import { useHistory } from "./hooks/use_history.ts";

/** The solve times that the user chose to sync. Signed-in only. */
export default function HistoryPage() {
    const { status, offline } = useAuth();
    const [settings, setSetting] = useSettings();
    const [asking, setAsking] = useState(false);
    usePageHeader("My history");
    const signedIn = status === "signed-in";
    const { state, more, wipe } = useHistory(signedIn);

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
                    <HistoryTable items={state.items} titles={state.titles} />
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
                    onConfirm={() => {
                        setAsking(false);
                        wipe();
                    }}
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
