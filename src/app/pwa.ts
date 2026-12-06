import { registerSW } from "virtual:pwa-register";

import { setInstallEvent, type InstallPromptEvent } from "@/hooks/use_install.ts";
import { toast } from "@/components/ui/toast/toast.ts";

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
        setInstallEvent(e as InstallPromptEvent);
    });
    window.addEventListener("appinstalled", () => {
        setInstallEvent(null);
    });
};
