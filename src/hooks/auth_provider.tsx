import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from "react";

import { isOffline } from "@/services/fetch.ts";
import * as accountsApi from "@/services/accounts.ts";
import type { User } from "@/model/user.ts";
import { AuthContext, type Auth } from "@/hooks/auth.ts";

/**
 * A hint that this browser had a session. It is not a secret and not proof: the cookie is the proof.
 * Without the hint the app never calls the API on load, so a visitor who never signs in makes no request.
 */
const HINT_KEY = "cpr:signed-in";

const hasHint = (): boolean => {
    try {
        return localStorage.getItem(HINT_KEY) === "1";
    } catch {
        return false;
    }
};

const setHint = (on: boolean): void => {
    try {
        if (on) localStorage.setItem(HINT_KEY, "1");
        else localStorage.removeItem(HINT_KEY);
    } catch {
        // Storage can be blocked. The sign-in still works for this page load.
    }
};

export function AuthProvider({ children }: PropsWithChildren) {
    const [user, setUser] = useState<User | null>(null);
    const [checking, setChecking] = useState(hasHint);
    const [offline, setOffline] = useState(false);

    useEffect(() => {
        if (!hasHint()) return;
        let live = true;
        accountsApi.getMe().then(
            ({ user }) => {
                if (!live) return;
                setUser(user);
                setChecking(false);
            },
            (err: unknown) => {
                if (!live) return;
                if (isOffline(err)) setOffline(true);
                else setHint(false); // the server says the session is over
                setChecking(false);
            },
        );
        return () => {
            live = false;
        };
    }, []);

    const signedIn = useCallback((u: User) => {
        setHint(true);
        setUser(u);
        setOffline(false);
    }, []);

    const value = useMemo<Auth>(
        () => ({
            status: checking ? "checking" : user ? "signed-in" : "signed-out",
            user,
            offline,
            signUp: async (username, password, email) =>
                signedIn((await accountsApi.signUp(username, password, email)).user),
            logIn: async (username, password) => signedIn((await accountsApi.logIn(username, password)).user),
            logOut: async () => {
                // Forget locally first: signing out must work when the server cannot be reached.
                setHint(false);
                setUser(null);
                await accountsApi.logOut().catch(() => undefined);
            },
            forget: () => {
                setHint(false);
                setUser(null);
            },
            update: setUser,
        }),
        [checking, user, offline, signedIn],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
