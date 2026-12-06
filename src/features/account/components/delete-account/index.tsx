import Button from "@/components/ui/button/index.tsx";
import Field from "@/components/ui/field/index.tsx";
import { useDeleteAccount } from "../../hooks/use_delete_account.ts";

/** The choice for the published puzzles, the password, and the delete button. */
export default function DeleteAccount() {
    const { choice, setChoice, password, setPassword, error, busy, remove } = useDeleteAccount();

    return (
        <>
            <h2>Delete account</h2>
            <p className="auth-intro">
                This removes your account, your sign-ins, and the ratings, comments, follows and history tied to it. It
                cannot be undone. Progress and settings in this browser stay. Choose what happens to the puzzles you
                published:
            </p>
            <form className="auth-form" onSubmit={(e) => void remove(e)} noValidate>
                <div className="auth-choice" role="group" aria-label="Your published puzzles">
                    <Button size="sm" type="button" aria-pressed={choice === "keep"} onClick={() => setChoice("keep")}>
                        Keep them, without my name
                    </Button>
                    <Button
                        size="sm"
                        type="button"
                        aria-pressed={choice === "delete"}
                        onClick={() => setChoice("delete")}
                    >
                        Delete them too
                    </Button>
                </div>
                <Field id="auth-password" label="Password" className="auth-field">
                    <input
                        id="auth-password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                    />
                </Field>
                {error && (
                    <p className="auth-error" role="alert">
                        {error}
                    </p>
                )}
                <div className="auth-actions">
                    <Button type="submit" disabled={busy || !choice || !password}>
                        Delete my account
                    </Button>
                </div>
            </form>
        </>
    );
}
