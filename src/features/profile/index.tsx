import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { ApiError, describeError, isOffline } from "@/services/fetch.ts";
import * as communityApi from "@/services/community.ts";
import type { Profile } from "@/model/profile.ts";
import { useAuth } from "@/hooks/auth.ts";
import { usePageHeader } from "@/hooks/page_header.ts";
import { toast } from "@/components/ui/toast/toast.ts";
import { SummaryCard } from "@/features/puzzles/community.tsx";
import { useBrowse } from "@/features/puzzles/use_browse.ts";

import "@/features/puzzles/style.css";
import "./style.css";
import Button from "@/components/ui/button/index.tsx";

type Loaded = { name: string; profile?: Profile; problem?: "notfound" | "offline" | "error"; message?: string };

/** A creator's public page: bio, follower counts, a Follow button and their published puzzles. All text is plain text. */
export default function ProfilePage() {
    const { name = "" } = useParams();
    const { status } = useAuth();
    const [loaded, setLoaded] = useState<Loaded>();
    const [busy, setBusy] = useState(false);
    usePageHeader(name ? `@${name}` : undefined);

    useEffect(() => {
        const abort = new AbortController();
        communityApi.getProfile(name, abort.signal).then(
            (profile) => setLoaded({ name, profile }),
            (err: unknown) => {
                if (abort.signal.aborted) return;
                if (err instanceof ApiError && err.status === 404) setLoaded({ name, problem: "notfound" });
                else if (isOffline(err)) setLoaded({ name, problem: "offline" });
                else setLoaded({ name, problem: "error", message: describeError(err) });
            },
        );
        return () => abort.abort();
        // Sign-in changes whether "followed" is known, so ask again.
    }, [name, status]);

    const query = useMemo(
        () => ({ tag: "", variant: "", difficulty: "", author: name, sort: "newest" as const, feed: false }),
        [name],
    );
    const browse = useBrowse(query);

    const current = loaded?.name === name ? loaded : undefined;
    if (!current)
        return (
            <p className="profile-status" role="status">
                Loading…
            </p>
        );
    if (current.problem === "notfound") {
        return (
            <div className="profile-page">
                <h1>No such creator</h1>
                <p>
                    There is no user called {name}. <Link to="/puzzles">Browse puzzles</Link>
                </p>
            </div>
        );
    }
    if (current.problem === "offline") {
        return (
            <div className="profile-page">
                <h1>{name}</h1>
                <p role="status">Cannot reach the server, so this profile cannot be shown. Try again later.</p>
            </div>
        );
    }
    if (!current.profile) {
        return (
            <div className="profile-page">
                <h1>{name}</h1>
                <p role="alert">The server could not show this profile: {current.message}</p>
            </div>
        );
    }
    const profile = current.profile;

    const toggle = () => {
        setBusy(true);
        (profile.followed ? communityApi.unfollow(profile.username) : communityApi.follow(profile.username)).then(
            () => {
                setLoaded({
                    name,
                    profile: {
                        ...profile,
                        followed: !profile.followed,
                        followers: profile.followers + (profile.followed ? -1 : 1),
                    },
                });
                setBusy(false);
            },
            (err: unknown) => {
                setBusy(false);
                toast(describeError(err), { kind: "error", key: "follow" });
            },
        );
    };

    return (
        <div className="profile-page">
            <header className="profile-head">
                <h1>{profile.username}</h1>
                <p className="profile-counts">
                    {profile.followers} {profile.followers === 1 ? "follower" : "followers"} · following{" "}
                    {profile.following} · joined {new Date(profile.createdAt).toLocaleDateString()}
                </p>
                {profile.bio && <p className="profile-bio">{profile.bio}</p>}
                {profile.me ? (
                    <p>
                        <Link to="/account">Edit your bio</Link>
                    </p>
                ) : status === "signed-in" ? (
                    <Button
                        size="sm"
                        type="button"

                        disabled={busy}
                        aria-pressed={profile.followed}
                        onClick={toggle}
                    >
                        {profile.followed ? "Following" : "Follow"}
                    </Button>
                ) : (
                    <p>
                        <Link to="/login" state={{ from: `/u/${profile.username}` }}>
                            Sign in
                        </Link>{" "}
                        to follow {profile.username}.
                    </p>
                )}
            </header>

            <section aria-labelledby="profile-puzzles">
                <h2 id="profile-puzzles">Puzzles</h2>
                {browse.status === "loading" && <p role="status">Loading puzzles…</p>}
                {browse.status === "offline" && <p role="status">Cannot reach the server to list puzzles.</p>}
                {browse.status === "error" && <p role="alert">{browse.message}</p>}
                {browse.status === "ready" && browse.items.length === 0 && (
                    <p role="status">{profile.username} has not published a puzzle yet.</p>
                )}
                {browse.status === "ready" && browse.items.length > 0 && (
                    <>
                        <div className="puzzles-list">
                            {browse.items.map((p) => (
                                <SummaryCard key={p.id} puzzle={p} />
                            ))}
                        </div>
                        {browse.hasMore && (
                            <Button
                                type="button"

                                disabled={browse.loadingMore}
                                onClick={browse.loadMore}
                            >
                                {browse.loadingMore ? "Loading…" : "Show more"}
                            </Button>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}
