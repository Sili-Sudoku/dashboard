import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import * as accountsApi from "@/services/accounts.ts";
import { useAuth } from "@/app/auth.ts";
import { usePageHeader } from "@/app/page_header.ts";
import { toast } from "@/app/toast.ts";

import BioSection from "./bio_section.tsx";
import ClaimSection from "./claim_section.tsx";
import { messageFor } from "./messages.ts";
import "./style.css";

export default function AccountPage() {
    const { status, user, forget } = useAuth();
    const navigate = useNavigate();
    usePageHeader("Account");

    const [choice, setChoice] = useState<"keep" | "delete" | null>(null);
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    if (status === "checking") return null;
    if (status === "signed-out" || !user) {
        return <Navigate to="/login" state={{ from: "/account" }} replace />;
    }

    const remove = async (e: FormEvent) => {
        e.preventDefault();
        if (!choice) return;
        setBusy(true);
        setError("");
        try {
            await accountsApi.deleteMe(password, choice);
            forget();
            toast("Your account is deleted.", { kind: "success", key: "auth" });
            void navigate("/", { replace: true });
        } catch (err) {
            setError(messageFor(err));
            setBusy(false);
        }
    };

    return (
        <div className="auth-page">
            <h1>Account</h1>
            <dl className="auth-facts">
                <dt>Username</dt>
                <dd>{user.username}</dd>
                <dt>Email</dt>
                <dd>{user.email ?? "none"}</dd>
                <dt>Joined</dt>
                <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
            </dl>
            <p>
                <Link to={`/u/${user.username}`}>Your public profile</Link>
            </p>

            <BioSection />

            <ClaimSection />

            <h2>Delete account</h2>
            <p className="auth-intro">
                This removes your account, your sign-ins, and the ratings, comments, follows and history tied to it. It
                cannot be undone. Progress and settings in this browser stay. Choose what happens to the puzzles you
                published:
            </p>
            <form className="auth-form" onSubmit={(e) => void remove(e)} noValidate>
                <div className="auth-choice" role="group" aria-label="Your published puzzles">
                    <button
                        type="button"
                        className="btn btn-sm"
                        aria-pressed={choice === "keep"}
                        onClick={() => setChoice("keep")}
                    >
                        Keep them, without my name
                    </button>
                    <button
                        type="button"
                        className="btn btn-sm"
                        aria-pressed={choice === "delete"}
                        onClick={() => setChoice("delete")}
                    >
                        Delete them too
                    </button>
                </div>
                <div className="auth-field">
                    <label htmlFor="auth-password">Password</label>
                    <input
                        id="auth-password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                    />
                </div>
                {error && (
                    <p className="auth-error" role="alert">
                        {error}
                    </p>
                )}
                <div className="auth-actions">
                    <button type="submit" className="btn" disabled={busy || !choice || !password}>
                        Delete my account
                    </button>
                </div>
            </form>
        </div>
    );
}
