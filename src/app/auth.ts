import { createContext, useContext } from "react";

import type { User } from "@/model/user.ts";

/**
 * "checking": a page load that thinks it is signed in is asking the API.
 * "signed-out": nobody is signed in, or the API cannot say (then `offline` is true).
 */
export interface Auth {
    status: "checking" | "signed-out" | "signed-in";
    user: User | null;
    /** The API could not be reached, so a stored sign-in could not be confirmed. */
    offline: boolean;
    signUp: (username: string, password: string, email: string) => Promise<void>;
    logIn: (username: string, password: string) => Promise<void>;
    logOut: () => Promise<void>;
    /** After the account is deleted on the server. */
    forget: () => void;
    /** Replace the signed-in user, for example after the bio changed. */
    update: (user: User) => void;
}

const nothing = () => Promise.reject(new Error("no AuthProvider"));

/** The default is a signed-out visitor, so a page rendered without the provider (tests) still works. */
export const AuthContext = createContext<Auth>({
    status: "signed-out",
    user: null,
    offline: false,
    signUp: nothing,
    logIn: nothing,
    logOut: nothing,
    forget: () => undefined,
    update: () => undefined,
});

export const useAuth = (): Auth => useContext(AuthContext);
