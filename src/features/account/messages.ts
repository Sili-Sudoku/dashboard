import { describeError } from "@/services/fetch.ts";

/** Texts for the error codes of the account routes. Anything else uses the server's own message. */
const MESSAGES: Record<string, string> = {
    bad_credentials: "Wrong username or password.",
    username_taken: "That username is taken.",
    invalid_username: "A username has 3 to 24 letters, digits or underscores.",
    weak_password: "A password has 10 to 200 characters.",
    invalid_email: "That email address does not look right.",
    rate_limited: "Too many attempts. Wait a few minutes and try again.",
};

export const messageFor = (err: unknown): string => {
    const code = (err as { code?: string }).code ?? "";
    return MESSAGES[code] ?? describeError(err);
};
