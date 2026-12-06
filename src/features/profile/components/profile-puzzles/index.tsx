import { SummaryCard } from "@/features/puzzles/index.ts";
import Button from "@/components/ui/button/index.tsx";
import type { useProfilePuzzles } from "../../hooks/use_profile_puzzles.ts";

import "./style.css";

interface Props {
    username: string;
    browse: ReturnType<typeof useProfilePuzzles>;
}

/** The puzzles that the creator published: one card for each, and a button for more. */
export default function ProfilePuzzles({ username, browse }: Props) {
    return (
        <section aria-labelledby="profile-puzzles">
            <h2 id="profile-puzzles">Puzzles</h2>
            {browse.status === "loading" && <p role="status">Loading puzzles…</p>}
            {browse.status === "offline" && <p role="status">Cannot reach the server to list puzzles.</p>}
            {browse.status === "error" && <p role="alert">{browse.message}</p>}
            {browse.status === "ready" && browse.items.length === 0 && (
                <p role="status">{username} has not published a puzzle yet.</p>
            )}
            {browse.status === "ready" && browse.items.length > 0 && (
                <>
                    <div className="puzzles-list">
                        {browse.items.map((p) => (
                            <SummaryCard key={p.id} puzzle={p} />
                        ))}
                    </div>
                    {browse.hasMore && (
                        <Button type="button" disabled={browse.loadingMore} onClick={browse.loadMore}>
                            {browse.loadingMore ? "Loading…" : "Show more"}
                        </Button>
                    )}
                </>
            )}
        </section>
    );
}
