import { useEffect } from "react";

import { useAuth } from "@/hooks/auth.ts";
import { useSettings } from "@/hooks/use_settings.ts";
import { SOLVED_EVENT } from "@/engine/runtime/session_types.ts";

import { SYNCED_EVENT, forgetSent, pull, push } from "./sync.ts";

const DEBOUNCE_MS = 2000;
const RETRY_MS = 30_000;
const MAX_RETRIES = 5;

/**
 * Runs the opt-in sync: once when it starts (merge both ways), then after each solve.
 * It renders nothing and never shows an error. A failed sync tries again a few times and then waits for the next solve.
 * With the setting off, or signed out, it does nothing at all, so the app makes no request.
 */
export function HistorySync() {
    const { status } = useAuth();
    const [settings] = useSettings();
    const enabled = status === "signed-in" && settings.syncHistory;

    useEffect(() => {
        if (!enabled) return;
        let stopped = false;
        let timer: number | undefined;
        let retries = 0;

        const run = (first: boolean) => {
            window.clearTimeout(timer);
            (first ? push().then(pull) : push()).then(
                () => {
                    retries = 0;
                    window.dispatchEvent(new Event(SYNCED_EVENT));
                },
                () => {
                    if (stopped || retries >= MAX_RETRIES) return;
                    retries++;
                    timer = window.setTimeout(() => run(first), RETRY_MS * retries);
                },
            );
        };
        const soon = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => run(false), DEBOUNCE_MS);
        };

        forgetSent();
        run(true);
        window.addEventListener(SOLVED_EVENT, soon);
        window.addEventListener("online", soon);
        return () => {
            stopped = true;
            window.clearTimeout(timer);
            window.removeEventListener(SOLVED_EVENT, soon);
            window.removeEventListener("online", soon);
        };
    }, [enabled]);

    return null;
}
