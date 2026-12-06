import { useSyncExternalStore } from "react";

/** The deferred install prompt of the browser (Chromium only; not in lib.dom). */
export interface InstallPromptEvent extends Event {
    prompt(): Promise<void>;
}

let installEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

/** The startup code in app/pwa.ts calls this when the browser offers the install prompt, or when the app is installed. */
export const setInstallEvent = (event: InstallPromptEvent | null): void => {
    installEvent = event;
    listeners.forEach((l) => l());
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
