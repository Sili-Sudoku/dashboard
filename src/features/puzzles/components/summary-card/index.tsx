import { Link } from "react-router-dom";

import type { PuzzleSummary } from "@/model/puzzle.ts";

import "./style.css";

/** One published puzzle: the title, the setter, the rating, and the chips. The whole card opens the puzzle. */
export default function SummaryCard({ puzzle: p }: { puzzle: PuzzleSummary }) {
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
