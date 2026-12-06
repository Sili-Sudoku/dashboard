import { useState, type FormEvent } from "react";

import { describeError } from "@/services/fetch.ts";
import * as accountsApi from "@/services/accounts.ts";
import { useAuth } from "@/hooks/auth.ts";
import { toast } from "@/components/ui/toast/toast.ts";
import Button from "@/components/ui/button/index.tsx";
import Field from "@/components/ui/field/index.tsx";

const MAX = 500;

/** The public bio. Plain text: it shows on your profile page as text, never as markup. */
export default function BioSection() {
    const { user, update } = useAuth();
    const [bio, setBio] = useState(user?.bio ?? "");
    const [busy, setBusy] = useState(false);
    if (!user) return null;

    const save = (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        accountsApi.setBio(bio).then(
            ({ user: next }) => {
                update(next);
                setBio(next.bio);
                setBusy(false);
                toast("Bio saved.", { kind: "success", key: "bio" });
            },
            (err: unknown) => {
                setBusy(false);
                toast(describeError(err), { kind: "error", key: "bio" });
            },
        );
    };

    return (
        <form className="auth-form" onSubmit={save}>
            <h2>Public bio</h2>
            <Field id="bio" label="About you (plain text, shown on your profile)" className="auth-field">
                <textarea id="bio" value={bio} maxLength={MAX} rows={4} onChange={(e) => setBio(e.target.value)} />
                <small>
                    {bio.length} / {MAX}
                </small>
            </Field>
            <div className="auth-actions">
                <Button size="sm" type="submit" disabled={busy || bio.trim() === user.bio}>
                    Save bio
                </Button>
            </div>
        </form>
    );
}
