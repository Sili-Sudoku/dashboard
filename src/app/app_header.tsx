import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Moon, Settings as SettingsIcon, Sun } from "lucide-react";
import { APP_TITLE } from "@/app/app_title.ts";
import { AccountMenu } from "@/layouts/site/account_menu.tsx";
import { useTheme } from "@/hooks/use_theme.ts";
import { type PageHeader } from "@/hooks/page_header.ts";
import Button from "@/components/ui/button/index.tsx";

/** The top bar: the logo, the page title that Play and Author register, and the navigation. */
export function AppHeader({
    pageHeader,
    setActionsSlot,
}: {
    pageHeader: PageHeader | null;
    setActionsSlot: (el: HTMLElement | null) => void;
}) {
    const { theme, toggleTheme } = useTheme();
    const { pathname, key } = useLocation();
    const navigate = useNavigate();
    return (
        <header className="app-header">
            <div className="app-header-title">
                <Link to="/" className="logo">
                    {APP_TITLE}
                </Link>
                {/* Play and Author register their own title here with usePageHeader.
                                They do not render a big in-page h1+p.
                                The description (when there is one) is a native hover tooltip.
                                It does not use another line.
                                Routes that set no title (Home) use the tagline. */}
                {pageHeader ? (
                    <span className="app-header-page" title={pageHeader.description}>
                        <span className="app-header-sep" aria-hidden="true">
                            ›
                        </span>
                        {pageHeader.title}
                        {pageHeader.byline &&
                            (pageHeader.onBylineClick ? (
                                <button
                                    type="button"
                                    className="app-header-byline app-header-byline-link"
                                    onClick={pageHeader.onBylineClick}
                                >
                                    {pageHeader.byline}
                                </button>
                            ) : (
                                <span className="app-header-byline">{pageHeader.byline}</span>
                            ))}
                    </span>
                ) : (
                    <span className="tagline">Variant sudoku, in your browser.</span>
                )}
            </div>
            {/* Play portals its View JSON/Share buttons in here (see page_header.ts).
                            It does not render its own row. */}
            <span className="app-header-actions" ref={setActionsSlot} />
            <nav>
                <NavLink to="/puzzles">Puzzles</NavLink>
                <NavLink to="/new">Author</NavLink>
                {/* On the settings page the gear is a way back (key "default" = no in-app history). */}
                {pathname === "/settings" ? (
                    <Button
                        size="sm"
                        type="button"

                        aria-current="page"
                        aria-label="Close settings"
                        onClick={() => void (key === "default" ? navigate("/") : navigate(-1))}
                    >
                        <SettingsIcon size={16} />
                    </Button>
                ) : (
                    <NavLink to="/settings" className="btn btn-sm" aria-label="Settings">
                        <SettingsIcon size={16} />
                    </NavLink>
                )}
                <AccountMenu />
                <Button
                    size="sm"
                    type="button"

                    onClick={toggleTheme}
                    aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                >
                    {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
                </Button>
            </nav>
        </header>
    );
}
