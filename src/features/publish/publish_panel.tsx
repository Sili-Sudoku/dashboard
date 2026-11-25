import { useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/app/auth.ts";
import { toast } from "@/app/toast.ts";
import { compilePuzzle } from "@/runtime/compile.ts";
import { solve, type SolveResult } from "@/runtime/solver.ts";
import { parseSourceUrl } from "@/runtime/source_link.ts";
import type { PuzzleDefinition } from "@/runtime/puzzle.ts";
import { definitions } from "@/definitions/index.ts";

import { usePublish } from "./use_publish.ts";
import "./style.css";

const CHECK_TEXT: Record<SolveResult["status"], string> = {
    unique: "Unique solution. Solvers can rely on it.",
    multiple: "More than one solution. You can still publish, but solvers may be unhappy.",
    none: "No solution. The givens conflict, so this cannot be published.",
    unknown: "The check timed out, so the number of solutions is not known. The server will check again.",
};

interface Props {
    definition: PuzzleDefinition;
}

/**
 * The Publish step of the Author page. Publishing needs the server. Everything else on the page does not,
 * so a failure here only shows a message in this panel.
 */
export default function PublishPanel({ definition }: Props) {
    const { status: authStatus, user } = useAuth();
    const { state, publish, reset } = usePublish();
    const [author, setAuthor] = useState(definition.metadata.author ?? "");
    const [source, setSource] = useState(definition.metadata.source ?? "");
    const [checking, setChecking] = useState(false);
    const [check, setCheck] = useState<SolveResult["status"]>();

    const sourceBad = source.trim() !== "" && !parseSourceUrl(source.trim());
    const busy = state.step === "sending" || state.step === "pending" || checking;
    const signedIn = authStatus === "signed-in" && user;

    const withCredit = (): PuzzleDefinition => ({
        ...definition,
        metadata: {
            ...definition.metadata,
            author: author.trim() || undefined,
            source: source.trim() || undefined,
        },
    });

    const runCheck = async () => {
        const compiled = compilePuzzle(definition, definitions);
        if (compiled instanceof Error) {
            toast(compiled.message, { kind: "error", key: "publish" });
            return;
        }
        setChecking(true);
        setCheck(undefined);
        const result = await solve(compiled);
        setChecking(false);
        setCheck(result.status);
    };

    const copy = async (text: string, what: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast(`${what} copied`, { kind: "success", key: "publish" });
        } catch {
            window.prompt("Copy:", text);
        }
    };

    if (state.step === "published") {
        const link = `${window.location.origin}/p/${state.id}`;
        return (
            <section className="publish-panel" aria-label="Publish">
                <h2>Published</h2>
                <p role="status">Your puzzle passed the check and is public.</p>
                {state.warnings.includes("many_solutions") && (
                    <p className="publish-note">The puzzle has more than one solution.</p>
                )}
                <div className="publish-row">
                    <code className="publish-link">{link}</code>
                    <button type="button" className="btn btn-sm" onClick={() => void copy(link, "Link")}>
                        Copy link
                    </button>
                    <Link to={`/p/${state.id}`} className="btn btn-sm">
                        Open
                    </Link>
                </div>
                {state.deleteToken && (
                    <div className="publish-token" role="alert">
                        <p>
                            <strong>Save your delete token.</strong> You are not signed in, so this token is the only
                            way to delete this puzzle. It is shown once. This browser also keeps a copy.
                        </p>
                        <div className="publish-row">
                            <code>{state.deleteToken}</code>
                            <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => void copy(state.deleteToken ?? "", "Token")}
                            >
                                Copy token
                            </button>
                        </div>
                        <p>
                            <Link to="/signup">Create an account</Link> to keep your puzzles under your name.
                        </p>
                    </div>
                )}
                <button type="button" className="btn btn-sm" onClick={reset}>
                    Publish another change
                </button>
            </section>
        );
    }

    return (
        <section className="publish-panel" aria-label="Publish">
            <h2>Publish</h2>
            <p className="publish-note">
                Publishing puts the puzzle on this site, where anyone can find and solve it. The server checks it first.
            </p>

            <div className="publish-check">
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void runCheck()}>
                    {checking ? "Checking…" : "Check uniqueness"}
                </button>
                {check && (
                    <p role="status" data-result={check}>
                        {CHECK_TEXT[check]}
                    </p>
                )}
            </div>

            <div className="publish-field">
                <label htmlFor="publish-author">Author credit</label>
                <input
                    id="publish-author"
                    value={author}
                    maxLength={100}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder={signedIn ? user.username : "Your name, or the maker's name"}
                />
            </div>
            <div className="publish-field">
                <label htmlFor="publish-source">Source link (optional)</label>
                <input
                    id="publish-source"
                    value={source}
                    maxLength={500}
                    inputMode="url"
                    onChange={(e) => setSource(e.target.value)}
                    aria-invalid={sourceBad}
                    aria-describedby="publish-source-hint"
                    placeholder="https://"
                />
                <small id="publish-source-hint">
                    {sourceBad ? "Use a link that starts with https://." : "Where the puzzle came from. Shown as text."}
                </small>
            </div>

            <p className="publish-licence">
                You keep your rights to the puzzle. By publishing it you let the site show it and pass it on to other
                people on the site, and the permission ends when you delete it. See{" "}
                <Link to="/ownership">Puzzle ownership</Link>. Publish only puzzles you made, or have the maker&apos;s
                permission for.
            </p>
            {!signedIn && (
                <p className="publish-note">
                    You are not signed in. You can still publish: you get a delete token to keep.{" "}
                    <Link to="/login" state={{ from: "/new" }}>
                        Sign in
                    </Link>{" "}
                    to publish under your name.
                </p>
            )}

            {state.step === "rejected" && (
                <div className="publish-error" role="alert">
                    <p>The server did not accept the puzzle:</p>
                    <ul>
                        {state.errors.map((e) => (
                            <li key={e}>{e}</li>
                        ))}
                    </ul>
                </div>
            )}
            {state.step === "failed" && (
                <p className="publish-error" role="alert">
                    {state.message}
                    {state.offline && " Your puzzle is not lost: you can keep editing and try again."}
                </p>
            )}
            {state.step === "pending" && <p role="status">Stored. The server is checking the puzzle…</p>}

            <div className="publish-row">
                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || sourceBad || check === "none"}
                    onClick={() => void publish(withCredit())}
                >
                    {state.step === "sending" || state.step === "pending" ? "Publishing…" : "Publish"}
                </button>
            </div>
        </section>
    );
}
