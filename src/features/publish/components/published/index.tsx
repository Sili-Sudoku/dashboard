import { Link } from "react-router-dom";

import { toast } from "@/components/ui/toast/toast.ts";
import Button from "@/components/ui/button/index.tsx";
import type { PublishState } from "../../hooks/use_publish.ts";

import "./style.css";

interface Props {
    state: Extract<PublishState, { step: "published" }>;
    onReset: () => void;
}

const copy = async (text: string, what: string) => {
    try {
        await navigator.clipboard.writeText(text);
        toast(`${what} copied`, { kind: "success", key: "publish" });
    } catch {
        window.prompt("Copy:", text);
    }
};

/** The result of a publish: the link, and the delete token for a user who is not signed in. */
export default function Published({ state, onReset }: Props) {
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
                <Button size="sm" type="button" onClick={() => void copy(link, "Link")}>
                    Copy link
                </Button>
                <Link to={`/p/${state.id}`} className="btn btn-sm">
                    Open
                </Link>
            </div>
            {state.deleteToken && (
                <div className="publish-token" role="alert">
                    <p>
                        <strong>Save your delete token.</strong> You are not signed in, so this token is the only way to
                        delete this puzzle. It is shown once. This browser also keeps a copy.
                    </p>
                    <div className="publish-row">
                        <code>{state.deleteToken}</code>
                        <Button size="sm" type="button" onClick={() => void copy(state.deleteToken ?? "", "Token")}>
                            Copy token
                        </Button>
                    </div>
                    <p>
                        <Link to="/signup">Create an account</Link> to keep your puzzles under your name.
                    </p>
                </div>
            )}
            <Button size="sm" type="button" onClick={onReset}>
                Publish another change
            </Button>
        </section>
    );
}
