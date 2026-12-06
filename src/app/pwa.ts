import { useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";

import { toast } from "@/components/ui/toast/toast.ts";

/** The deferred install prompt of the browser (Chromium only; not in lib.dom). */
interface InstallPromptEvent extends Event {
    prompt(): Promise<void>;
}

let installEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Call once at startup. It registers the service worker and connects the toasts and the install prompt. */
export const initPwa = (): void => {
    if (import.meta.env.DEV) return; // no service worker in the dev server
    registerSW({ onOfflineReady: () => toast("The app now works offline.", { key: "pwa" }) });

    window.addEventListener("offline", () =>
        toast("The device is offline. Saved puzzles and progress still work.", { key: "net" }),
    );
    window.addEventListener("online", () => toast("Back online.", { key: "net", kind: "success" }));
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        installEvent = e as InstallPromptEvent;
        emit();
    });
    window.addEventListener("appinstalled", () => {
        installEvent = null;
        emit();
    });
};

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
};

/** Returns an install function, or null when the browser does not offer to install the app. */
export const useInstall = (): (() => void) | null => {
    const event = useSyncExternalStore(subscribe, () => installEvent);
    return event ? () => void event.prompt() : null;
};
