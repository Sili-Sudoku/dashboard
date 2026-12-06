import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import { toast } from "@/components/ui/toast/toast.ts";
import { readTokens } from "@/services/delete_tokens.ts";

import { messageFor } from "../messages.ts";

/** The fields and the submit action of the sign-in and sign-up form. `from` is the page to go to after it. */
export function useAuthForm(signup: boolean, from: string) {
    const { logIn, signUp } = useAuth();
    const navigate = useNavigate();
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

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

    return { username, setUsername, password, setPassword, email, setEmail, error, busy, submit };
}
