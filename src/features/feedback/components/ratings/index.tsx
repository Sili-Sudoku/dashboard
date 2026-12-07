import "./style.css";

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Star } from "lucide-react";

import { describeError } from "@/services/fetch.ts";
import * as communityApi from "@/services/community.ts";
import type { RatingSummary, SolveStats } from "@/model/rating.ts";
import { useAuth } from "@/hooks/auth.ts";
import { toast } from "@/components/ui/toast/toast.ts";

interface Loaded {
    id: string;
    ratings?: RatingSummary;
    stats?: SolveStats;
    failed?: boolean;
}

const clock = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    return `${m}:${String(seconds % 60).padStart(2, "0")}`;
};

function Scale({ label, value, onPick }: { label: string; value: number; onPick: (n: number) => void }) {
    return (
        <div className="fb-scale" role="group" aria-label={label}>
            <span className="fb-scale-label">{label}</span>
            <span className="fb-scale-stars">
                {[1, 2, 3, 4, 5].map((n) => (
                    <button
                        key={n}
                        type="button"
                        className={`fb-dot ${n <= value ? "on" : ""}`}
                        aria-pressed={n === value}
                        aria-label={`${n} of 5`}
                        onClick={() => onPick(n === value ? 0 : n)}
                    >
                        <Star size={16} />
                    </button>
                ))}
            </span>
        </div>
    );
}

/** The totals of the stars and the felt difficulty, how long solvers took, and the input for your own vote. */
export default function Ratings({ id, mine }: { id: string; mine: boolean }) {
    const { status, offline } = useAuth();
    const [loaded, setLoaded] = useState<Loaded>();
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const abort = new AbortController();
        Promise.all([communityApi.getRatings(id, abort.signal), communityApi.getSolveStats(id, abort.signal)]).then(
            ([ratings, stats]) => setLoaded({ id, ratings, stats }),
            () => {
                if (!abort.signal.aborted) setLoaded({ id, failed: true });
            },
        );
        return () => abort.abort();
    }, [id, status]);

    const current = loaded?.id === id ? loaded : undefined;
    if (!current) return <p role="status">Loading ratings…</p>;
    if (current.failed || !current.ratings) return <p>Ratings are not available right now.</p>;
    const { ratings, stats } = current;

    const vote = (stars: number, difficulty: number) => {
        setSaving(true);
        communityApi.putRating(id, stars, difficulty).then(
            (next) => {
                setLoaded({ id, ratings: next, stats });
                setSaving(false);
            },
            (err: unknown) => {
                setSaving(false);
                toast(describeError(err), { kind: "error", key: "rating" });
            },
        );
    };

    return (
        <div className="fb-ratings">
            <p className="fb-totals">
                {ratings.ratingCount > 0
                    ? `${ratings.rating} of 5 stars from ${ratings.ratingCount} ${ratings.ratingCount === 1 ? "person" : "people"}.`
                    : "No stars yet."}{" "}
                {ratings.difficultyCount > 0 && `Felt difficulty: ${ratings.feltDifficulty} of 5.`}
            </p>
            {stats && stats.solves > 0 && stats.medianSeconds !== null && (
                <p className="fb-totals">
                    {stats.solves} {stats.solves === 1 ? "solver" : "solvers"}, median time {clock(stats.medianSeconds)}
                    .
                </p>
            )}
            {status === "signed-in" && !mine && (
                <div className="fb-vote" aria-busy={saving}>
                    <Scale
                        label="Quality"
                        value={ratings.mine?.stars ?? 0}
                        onPick={(n) => vote(n, ratings.mine?.difficulty ?? 0)}
                    />
                    <Scale
                        label="Felt difficulty"
                        value={ratings.mine?.difficulty ?? 0}
                        onPick={(n) => vote(ratings.mine?.stars ?? 0, n)}
                    />
                </div>
            )}
            {status === "signed-in" && mine && <p className="fb-note">You cannot rate your own puzzle.</p>}
            {status !== "signed-in" && !offline && (
                <p className="fb-note">
                    <Link to="/login" state={{ from: `/p/${id}` }}>
                        Sign in
                    </Link>{" "}
                    to rate this puzzle.
                </p>
            )}
        </div>
    );
}
