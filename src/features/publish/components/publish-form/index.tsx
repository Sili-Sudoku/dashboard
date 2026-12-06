import { Link } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import Button from "@/components/ui/button/index.tsx";
import CreditFields from "../credit-fields";
import PublishErrors from "../publish-errors";
import UniquenessCheck from "../uniqueness-check";
import type { PublishForm } from "../../hooks/use_publish_form.ts";
import type { PublishState } from "../../hooks/use_publish.ts";

import "./style.css";

interface Props {
    state: PublishState;
    form: PublishForm;
    onPublish: () => void;
}

/** The step before a publish: the check, the credit, the licence note, and the Publish button. */
export default function PublishFormView({ state, form, onPublish }: Props) {
    const { status: authStatus, user } = useAuth();
    const signedIn = authStatus === "signed-in" && user;
    const sending = state.step === "sending" || state.step === "pending";
    const busy = sending || form.checking;

    return (
        <section className="publish-panel" aria-label="Publish">
            <h2>Publish</h2>
            <p className="publish-note">
                Publishing puts the puzzle on this site, where anyone can find and solve it. The server checks it first.
            </p>

            <UniquenessCheck
                busy={busy}
                checking={form.checking}
                check={form.check}
                onCheck={() => void form.runCheck()}
            />

            <CreditFields
                author={form.author}
                source={form.source}
                sourceBad={form.sourceBad}
                username={signedIn ? user.username : undefined}
                onAuthor={form.setAuthor}
                onSource={form.setSource}
            />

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

            <PublishErrors state={state} />

            <div className="publish-row">
                <Button
                    variant="primary"
                    type="button"
                    disabled={busy || form.sourceBad || form.check === "none"}
                    onClick={onPublish}
                >
                    {sending ? "Publishing…" : "Publish"}
                </Button>
            </div>
        </section>
    );
}
