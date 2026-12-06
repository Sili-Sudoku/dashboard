/** Ratings and solve statistics of a published puzzle. The shapes follow contract/openapi.yaml. */

export interface RatingSummary {
    ratingCount: number;
    rating: number;
    difficultyCount: number;
    feltDifficulty: number;
    /** Your own rating when signed in. 0 means not given. */
    mine: { stars: number; difficulty: number } | null;
}

export interface SolveStats {
    solves: number;
    medianSeconds: number | null;
}
