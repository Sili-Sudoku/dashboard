/** Accounts and sessions: sign up, sign in, sign out, the signed-in user. */
import type { User } from "@/model/user.ts";
import { request } from "@/services/fetch.ts";

export const signUp = (username: string, password: string, email: string): Promise<{ user: User }> =>
    request("POST", "/v1/accounts", { body: { username, password, ...(email ? { email } : {}) } });

export const logIn = (username: string, password: string): Promise<{ user: User }> =>
    request("POST", "/v1/sessions", { body: { username, password } });

export const logOut = (): Promise<void> => request("DELETE", "/v1/sessions/current");

export const getMe = (): Promise<{ user: User }> => request("GET", "/v1/me");

export const deleteMe = (password: string, puzzles: "keep" | "delete"): Promise<void> =>
    request("DELETE", "/v1/me", { body: { password, puzzles } });

export const setBio = (bio: string): Promise<{ user: User }> => request("PATCH", "/v1/me", { body: { bio } });
