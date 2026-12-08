import { Link } from "react-router-dom";

import Button from "@/components/ui/button/index.tsx";
import PuzzleCard from "@/components/ui/puzzle-card/index.tsx";
import SummaryCard from "../summary-card";
import type { Community } from "../../hooks/use_community.ts";

import "./style.css";

const Placeholders = () => (
    <div className="puzzles-list" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
            <PuzzleCard key={i} placeholder />
        ))}
    </div>
);

/** The result of the list request: placeholders, a notice, or the cards with a button for more. */
export default function CommunityList({ community }: { community: Community }) {
    const { browse, fetched, loading, feed, filtered } = community;

    // Until there are cards, the invisible placeholders keep the height of the list. A notice lies over them,
    // so the page below does not jump when the answer is "none" (the page is static).
    const notice = browse !== undefined && (browse.status !== "ready" || browse.items.length === 0);

    return (
        <div className={notice ? "puzzles-slot" : undefined}>
            {(!browse || notice) && <Placeholders />}

            {browse?.status === "offline" && (
                <p className="puzzles-notice puzzles-notice--quiet" role="status">
                    Community puzzles are not available right now.{" "}
                    <Button size="sm" variant="ghost" type="button" disabled={loading} onClick={fetched.retry}>
                        {loading ? "Trying…" : "Try again"}
                    </Button>
                </p>
            )}

            {browse?.status === "error" && (
                <p className="puzzles-notice" role="alert">
                    The server could not list puzzles: {browse.message}{" "}
                    <Button size="sm" type="button" disabled={loading} onClick={fetched.retry}>
                        {loading ? "Trying…" : "Try again"}
                    </Button>
                </p>
            )}

            {browse?.status === "ready" && browse.items.length === 0 && (
                <p className="puzzles-notice" role="status">
                    {feed
                        ? "Nobody you follow has published yet."
                        : filtered
                          ? "No puzzle matches."
                          : "No puzzles yet. "}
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
                            <Button type="button" disabled={browse.loadingMore} onClick={fetched.loadMore}>
                                {browse.loadingMore ? "Loading…" : "Show more"}
                            </Button>
                            {browse.loadMoreFailed && <span role="alert"> Could not load more. Try again.</span>}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
