import { useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/services/fetch.ts";
import * as puzzlesApi from "@/services/puzzles.ts";
import { toast } from "@/components/ui/toast/toast.ts";
import { forgetToken, readTokens } from "@/features/publish/delete_tokens.ts";
import Button from "@/components/ui/button/index.tsx";

/** Puzzles that this browser published signed out can be attached to the account. The delete token is the proof. */
export default function ClaimSection() {
    const [ids, setIds] = useState(() => Object.keys(readTokens()));
    const [busy, setBusy] = useState(false);
    if (ids.length === 0) return null;

    const claim = async () => {
        setBusy(true);
        const tokens = readTokens();
        let attached = 0;
        let failed = 0;
        for (const id of ids) {
            try {
                await puzzlesApi.claimPuzzle(id, tokens[id] ?? "");
                attached++;
                forgetToken(id);
            } catch (err) {
                // Gone, or owned by someone else: the token is useless now.
                if (err instanceof ApiError && (err.status === 404 || err.status === 409)) forgetToken(id);
                else failed++;
            }
        }
        setIds(Object.keys(readTokens()));
        setBusy(false);
        toast(
            failed
                ? `Attached ${attached}. ${failed} failed; try again later.`
                : `Attached ${attached} to your account.`,
            { kind: failed ? "error" : "success", key: "claim" },
        );
    };

    return (
        <section aria-labelledby="claim-heading">
            <h2 id="claim-heading">Puzzles from this browser</h2>
            <p className="auth-intro">
                You published {ids.length} {ids.length === 1 ? "puzzle" : "puzzles"} here while signed out. Attach{" "}
                {ids.length === 1 ? "it" : "them"} to your account to publish under your name and delete{" "}
                {ids.length === 1 ? "it" : "them"} without a token.
            </p>
            <ul>
                {ids.map((id) => (
                    <li key={id}>
                        <Link to={`/p/${id}`}>{id}</Link>
                    </li>
                ))}
            </ul>
            <div className="auth-actions">
                <Button variant="primary" type="button" disabled={busy} onClick={() => void claim()}>
                    {busy ? "Attaching…" : "Attach to my account"}
                </Button>
            </div>
        </section>
    );
}
