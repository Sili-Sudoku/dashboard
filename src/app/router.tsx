import { APP_TITLE } from "@/app/app_title.ts";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import { HistorySync } from "@/features/history/history_sync.ts";
import { AppHeader } from "@/app/app_header.tsx";
import { AppRoutes } from "@/app/app_routes.tsx";
import { ErrorBoundary } from "@/components/ui/error-boundary/index.tsx";
import { ToastViewport } from "@/components/ui/toast/index.tsx";
import { PageActionsContext, PageHeaderContext, type PageHeader } from "@/hooks/page_header.ts";
import "@/layouts/site/style.css";

// Titles for routes that do not register their own title with usePageHeader.
// Play and Author register their own, and their title has priority.
// "/" and a puzzle that is not yet loaded use the bare app title.
const ROUTE_TITLES: Record<string, string> = {
    "/puzzles": "Puzzles",
    "/new": "Author a puzzle",
    "/settings": "Settings",
    "/ai": "AI disclaimer",
    "/ownership": "Puzzle ownership",
    "/login": "Sign in",
    "/signup": "Create account",
    "/account": "Account",
    "/history": "My history",
};
const KNOWN_PATHS = new Set(["/", ...Object.keys(ROUTE_TITLES)]);

export default function AppRouter() {
    const [pageHeader, setPageHeader] = useState<PageHeader | null>(null);
    // Passing the setter of useState directly to `ref` is the standard way to wait for a DOM node
    // and then re-render with it.
    // React calls the setter with the element on mount and unmount.
    // So the View JSON/Share buttons of Play can portal into the element when it exists.
    // They do not render their own row at the top of the page.
    const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
    // Play and Author both render a live puzzle board.
    // The board of Author is the embedded preview next to the JSON editor.
    // Both pages want the layout that fills the viewport (the flex-fill chain of board.css/player.css).
    // The default is a centered column.
    // The route drives this choice directly. A CSS :has(.board-wrap) structural match is not used.
    // That match depends on :has() support.
    // Without that support it does nothing and gives no error. The centered layout is the fallback.
    const { pathname } = useLocation();
    const isBoardRoute = pathname.startsWith("/p/") || pathname.startsWith("/i/") || pathname === "/new";
    // The landing page has its own full-bleed sections (hero/manifesto/closer bands).
    // They have their own palette and padding.
    // The centered 1100px column below is for the working pages of the app, not for this page.
    const isLandingRoute = pathname === "/";

    const routeTitle =
        pageHeader?.title ??
        ROUTE_TITLES[pathname] ??
        (KNOWN_PATHS.has(pathname) || pathname.startsWith("/p/") || pathname.startsWith("/i/")
            ? undefined
            : "Page not found");
    useEffect(() => {
        document.title = routeTitle ? `${routeTitle} · ${APP_TITLE}` : APP_TITLE;
    }, [routeTitle]);

    return (
        <PageActionsContext.Provider value={actionsSlot}>
            <PageHeaderContext.Provider value={setPageHeader}>
                <div className={`app${isBoardRoute ? " app--board" : ""}`}>
                    {/* The first stop in the tab order. It saves a keyboard user the six stops of the header. */}
                    <a
                        href="#main"
                        className="skip-link btn"
                        onClick={(e) => {
                            // A hash link would change the URL, and the router would treat that as navigation.
                            e.preventDefault();
                            document.getElementById("main")?.focus();
                        }}
                    >
                        Skip to content
                    </a>
                    <AppHeader pageHeader={pageHeader} setActionsSlot={setActionsSlot} />

                    <main
                        id="main"
                        tabIndex={-1}
                        className={`app-main${isBoardRoute ? " app-main--board" : ""}${
                            isLandingRoute ? " app-main--landing" : ""
                        }`}
                    >
                        <ErrorBoundary key={pathname}>
                            <AppRoutes />
                        </ErrorBoundary>
                    </main>
                    <ToastViewport />
                    <HistorySync />
                </div>
            </PageHeaderContext.Provider>
        </PageActionsContext.Provider>
    );
}
