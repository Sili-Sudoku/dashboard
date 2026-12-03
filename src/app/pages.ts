/** The lazy pages of the app. Each one loads its code on first use. */
export const pages = {
    puzzles: () => import("@/features/puzzles"),
    play: () => import("@/features/play"),
    author: () => import("@/features/author"),
    settings: () => import("@/features/settings"),
    ai: () => import("@/features/ai"),
    ownership: () => import("@/features/ownership"),
    auth: () => import("@/features/account/auth_page.tsx"),
    history: () => import("@/features/history"),
    profile: () => import("@/features/profile"),
    account: () => import("@/features/account/account_page.tsx"),
};

/** Loads every lazy page. Tests call it before they render the app, so no test waits for a page to load. */
export const preloadPages = (): Promise<unknown[]> => Promise.all(Object.values(pages).map((load) => load()));
