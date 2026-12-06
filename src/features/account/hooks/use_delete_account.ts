import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import * as accountsApi from "@/services/accounts.ts";
import { useAuth } from "@/hooks/auth.ts";
import { toast } from "@/components/ui/toast/toast.ts";

import { messageFor } from "../messages.ts";

/** The state of the form that deletes the account, and the submit action. */
export function useDeleteAccount() {
    const { forget } = useAuth();
    const navigate = useNavigate();
    const [choice, setChoice] = useState<"keep" | "delete" | null>(null);
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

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

    return { choice, setChoice, password, setPassword, error, busy, remove };
}
