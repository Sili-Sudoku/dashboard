import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import Landing from "@/features/landing";
import { PageLoader } from "@/components/ui/page-loader/index.tsx";
import { pages } from "@/app/pages.ts";
import NotFound from "@/app/not_found.tsx";

// Landing stays in the main bundle. It is the first page most visitors see.
// All other pages load on navigation.
// This way, the solver/renderer of Play and the visual builder and interop code of Author
// do not add weight to the landing page.
const PuzzleList = lazy(pages.puzzles);
const Play = lazy(pages.play);
const Author = lazy(pages.author);
const Settings = lazy(pages.settings);
const AiDisclaimer = lazy(pages.ai);
const PuzzleOwnership = lazy(pages.ownership);
const AuthPage = lazy(pages.auth);
const HistoryPage = lazy(pages.history);
const ProfilePage = lazy(pages.profile);
const AccountPage = lazy(pages.account);

/** The route table. A puzzle list holds its own space while it loads, so it has no spinner. */
export function AppRoutes() {
    const { pathname } = useLocation();
    return (
        <Suspense fallback={pathname === "/puzzles" ? null : <PageLoader />}>
            <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/puzzles" element={<PuzzleList />} />
                <Route path="/p/:ref" element={<Play />} />
                <Route path="/i/:ref" element={<Play imported />} />
                <Route path="/new" element={<Author />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/ai" element={<AiDisclaimer />} />
                <Route path="/ownership" element={<PuzzleOwnership />} />
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/signup" element={<AuthPage mode="signup" />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/u/:name" element={<ProfilePage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="*" element={<NotFound />} />
            </Routes>
        </Suspense>
    );
}
