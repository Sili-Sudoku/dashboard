import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/app";
import { initPwa } from "@/app/pwa.ts";

// Names the running build. The update e2e test reads it, and so can a bug report (document.documentElement.dataset.build).
document.documentElement.dataset.build = (import.meta.env.VITE_BUILD_ID as string | undefined) ?? "dev";

initPwa();

// Opens the private puzzles by id (`/p/private-<file name>`). The condition is false in a build, so none of it ships.
if (import.meta.env.DEV) await import("@/engine/puzzles/private_dev.ts");

ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
