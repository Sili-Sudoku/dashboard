import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import { usePageHeader } from "@/hooks/page_header.ts";
import { toast } from "@/components/ui/toast/toast.ts";
import { readTokens } from "@/features/publish/delete_tokens.ts";

import { messageFor } from "./messages.ts";
import "./style.css";
import Button from "@/components/ui/button/index.tsx";
import Field from "@/components/ui/field/index.tsx";

/** Sign in and sign up share one page layout. Signing in is optional: the whole app works without it. */
export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
    const { status, logIn, signUp } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const signup = mode === "signup";
    usePageHeader(signup ? "Create account" : "Sign in");

    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const from = (location.state as { from?: string } | null)?.from ?? "/";
    if (status === "signed-in") return <Navigate to={from} replace />;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            if (signup) await signUp(username, password, email.trim());
            else await logIn(username, password);
            const waiting = Object.keys(readTokens()).length;
            if (waiting > 0) {
                toast(
                    `${waiting} puzzle${waiting === 1 ? "" : "s"} published from this browser can be attached in Account.`,
                    {
                        kind: "info",
                        key: "claim",
                        duration: 10000,
                    },
                );
            }
            void navigate(from, { replace: true });
        } catch (err) {
            setError(messageFor(err));
            setBusy(false);
        }
    };

    return (
        <div className="auth-page">
            <h1>{signup ? "Create account" : "Sign in"}</h1>
            <p className="auth-intro">
                An account is optional. Solving, making and sharing by link all work without one. An account lets you
                publish puzzles under your name, rate, comment, follow creators and keep your solve history.
            </p>
            <form className="auth-form" onSubmit={(e) => void submit(e)} noValidate>
                <Field id="auth-username" label="Username" className="auth-field">
                    <input
                        id="auth-username"
                        aria-describedby={signup ? "auth-username-hint" : undefined}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={24}
                        required
                    />
                    {signup && (
                        <small id="auth-username-hint">
                            3 to 24 letters, digits or underscores. This is your public name.
                        </small>
                    )}
                </Field>
                <Field id="auth-password" label="Password" className="auth-field">
                    <input
                        id="auth-password"
                        aria-describedby={signup ? "auth-password-hint" : undefined}
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={signup ? "new-password" : "current-password"}
                        maxLength={200}
                        required
                    />
                    {signup && (
                        <small id="auth-password-hint">
                            At least 10 characters. There is no password reset yet, so keep it safe.
                        </small>
                    )}
                </Field>
                {signup && (
                    <Field id="auth-email" label="Email (optional)" className="auth-field">
                        <input
                            id="auth-email"
                            aria-describedby="auth-email-hint"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="email"
                            maxLength={254}
                        />
                        <small id="auth-email-hint">Not checked and not used for anything yet.</small>
                    </Field>
                )}
                {error && (
                    <p className="auth-error" role="alert">
                        {error}
                    </p>
                )}
                <div className="auth-actions">
                    <Button variant="primary" type="submit" disabled={busy}>
                        {signup ? "Create account" : "Sign in"}
                    </Button>
                    {signup ? (
                        <Link to="/login" state={{ from }} className="btn">
                            I have an account
                        </Link>
                    ) : (
                        <Link to="/signup" state={{ from }} className="btn">
                            Create account
                        </Link>
                    )}
                </div>
            </form>
        </div>
    );
}
