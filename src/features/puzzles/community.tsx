import { Link } from "react-router-dom";
import { useState } from "react";

import type { PuzzleSummary } from "@/api/types.ts";
import { useAuth } from "@/app/auth.ts";
import { OverflowMenu } from "@/app/overflow_menu.tsx";
import { definitions } from "@/definitions/index.ts";

import { useBrowse, type BrowseQuery } from "./use_browse.ts";

const DIFFICULTIES = ["trivial", "easy", "medium", "hard", "expert"];
const VARIANTS = Object.keys(definitions).sort();
const NONE: BrowseQuery = { tag: "", variant: "", difficulty: "", author: "", sort: "newest" };

export function SummaryCard({ puzzle: p }: { puzzle: PuzzleSummary }) {
    // Every field is plain text from a stranger. React escapes it; nothing here becomes HTML.
    // The whole card opens the puzzle (the title link stretches over it). The creator link sits above that.
    return (
        <div className="puzzle-card pc-stretch">
            <Link to={`/p/${p.id}`} className="pc-title pc-link">
                {p.title || "Untitled puzzle"}
            </Link>
            <p className="pc-desc">
                {p.author ? `by ${p.author}` : p.owner ? "by " : "by an unnamed setter"}
                {!p.author && p.owner && (
                    <Link to={`/u/${p.owner}`} className="pc-owner">
                        {p.owner}
                    </Link>
                )}
                {p.author && p.owner && (
                    <>
                        {" (published by "}
                        <Link to={`/u/${p.owner}`} className="pc-owner">
                            {p.owner}
                        </Link>
                        {")"}
                    </>
                )}
            </p>
            <div className="pc-meta">
                {p.ratingCount > 0 && (
                    <span title={`${p.ratingCount} ratings`}>
                        ★ {p.rating} ({p.ratingCount})
                    </span>
                )}
                {p.difficulty && <span>{p.difficulty}</span>}
                <span>{new Date(p.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="pc-sources">
                {p.variants.map((v) => (
                    <span key={v} className="pc-chip">
                        {v}
                    </span>
                ))}
                {p.tags.map((t) => (
                    <span key={`tag-${t}`} className="pc-chip pc-chip-tag">
                        {t}
                    </span>
                ))}
            </div>
        </div>
    );
}

const Skeletons = () => (
    <div className="puzzles-list" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="puzzle-card puzzle-card--skeleton">
                <div className="sk sk-title" />
                <div className="sk sk-line" />
                <div className="sk sk-line sk-short" />
            </div>
        ))}
    </div>
);

/** Published puzzles from the API. Without the API this shows one quiet line, and the bundled puzzles below stay. */
export default function CommunityPuzzles() {
    const { status } = useAuth();
    const [query, setQuery] = useState<BrowseQuery>(NONE);
    const [tagText, setTagText] = useState("");
    // The Following tab is only for a signed-in user. Without one, the list is always the full list.
    const feed = Boolean(query.feed) && status === "signed-in";
    const fetched = useBrowse(feed ? { ...query, feed } : { ...query, feed: false });
    const loading = fetched.status === "loading";
    // While a new fetch runs, keep the last result on screen (dimmed). The page below does not jump.
    const browse = fetched.status === "loading" ? fetched.stale : fetched;
    const filtered = !feed && Boolean(query.tag || query.variant || query.difficulty || query.author);

    return (
        <section className="puzzles-community" aria-labelledby="community-heading" aria-busy={loading}>
            <h2 id="community-heading">From the community</h2>

            {status === "signed-in" && (
                <div className="puzzles-tabs" role="group" aria-label="Which puzzles">
                    <button
                        type="button"
                        className={`btn btn-sm ${feed ? "" : "active"}`}
                        aria-pressed={!feed}
                        onClick={() => setQuery({ ...query, feed: false })}
                    >
                        Everyone
                    </button>
                    <button
                        type="button"
                        className={`btn btn-sm ${feed ? "active" : ""}`}
                        aria-pressed={feed}
                        onClick={() => setQuery({ ...query, feed: true })}
                    >
                        Following
                    </button>
                </div>
            )}

            {!feed && (
                <form
                    className="puzzles-filters"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setQuery({ ...query, tag: tagText.trim() });
                    }}
                >
                    <label className="puzzles-filter-tag">
                        <span>Tag</span>
                        <input value={tagText} maxLength={50} onChange={(e) => setTagText(e.target.value)} />
                    </label>
                    <button type="submit" className="btn btn-sm">
                        Filter
                    </button>
                    <OverflowMenu
                        label="Filter by variant"
                        text={query.variant ? `Variant: ${query.variant}` : "Variant"}
                        flat
                        align="start"
                        items={[
                            { label: "Any variant", onSelect: () => setQuery({ ...query, variant: "" }) },
                            ...VARIANTS.map((v) => ({ label: v, onSelect: () => setQuery({ ...query, variant: v }) })),
                        ]}
                    />
                    <OverflowMenu
                        label="Filter by difficulty"
                        text={query.difficulty ? `Difficulty: ${query.difficulty}` : "Difficulty"}
                        flat
                        align="start"
                        items={[
                            { label: "Any difficulty", onSelect: () => setQuery({ ...query, difficulty: "" }) },
                            ...DIFFICULTIES.map((d) => ({
                                label: d,
                                onSelect: () => setQuery({ ...query, difficulty: d }),
                            })),
                        ]}
                    />
                    <OverflowMenu
                        label="Sort puzzles"
                        text={query.sort === "top" ? "Top rated" : "Newest"}
                        flat
                        align="start"
                        items={[
                            { label: "Newest", onSelect: () => setQuery({ ...query, sort: "newest" }) },
                            { label: "Top rated", onSelect: () => setQuery({ ...query, sort: "top" }) },
                        ]}
                    />
                    {filtered && (
                        <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => {
                                setQuery({ ...NONE, sort: query.sort });
                                setTagText("");
                            }}
                        >
                            Clear filters
                        </button>
                    )}
                </form>
            )}

            {!browse && <Skeletons />}

            {browse?.status === "offline" && (
                <p className="puzzles-notice" role="status">
                    Cannot reach the server, so community puzzles are not shown. The bundled puzzles below work without
                    it.{" "}
                    <button type="button" className="btn btn-sm" disabled={loading} onClick={fetched.retry}>
                        {loading ? "Trying…" : "Try again"}
                    </button>
                </p>
            )}

            {browse?.status === "error" && (
                <p className="puzzles-notice" role="alert">
                    The server could not list puzzles: {browse.message}{" "}
                    <button type="button" className="btn btn-sm" disabled={loading} onClick={fetched.retry}>
                        {loading ? "Trying…" : "Try again"}
                    </button>
                </p>
            )}

            {browse?.status === "ready" && browse.items.length === 0 && (
                <p className="puzzles-notice" role="status">
                    {feed
                        ? "Nobody you follow has published a puzzle yet. Follow creators from their profile."
                        : filtered
                          ? "No published puzzle matches these filters."
                          : "Nobody has published a puzzle yet. "}
                    {!filtered && !feed && <Link to="/new">Be the first.</Link>}
                </p>
            )}

            {browse?.status === "ready" && browse.items.length > 0 && (
                <>
                    <div className={`puzzles-list${loading ? " puzzles-list--stale" : ""}`}>
                        {browse.items.map((p) => (
                            <SummaryCard key={p.id} puzzle={p} />
                        ))}
                    </div>
                    {browse.hasMore && (
                        <div className="puzzles-more">
                            <button
                                type="button"
                                className="btn"
                                disabled={browse.loadingMore}
                                onClick={fetched.loadMore}
                            >
                                {browse.loadingMore ? "Loading…" : "Show more"}
                            </button>
                            {browse.loadMoreFailed && <span role="alert"> Could not load more. Try again.</span>}
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
