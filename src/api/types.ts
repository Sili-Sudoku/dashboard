/** Shapes of the API responses. They follow contract/openapi.yaml (generated from scripts/contract/openapi.ts). */

export interface User {
    username: string;
    /** Only in your own account. */
    email?: string;
    /** Plain text, at most 500 characters. */
    bio: string;
    createdAt: string;
    isAdmin: boolean;
}

export interface Profile {
    username: string;
    /** Plain text from a stranger. Render it as text only. */
    bio: string;
    createdAt: string;
    followers: number;
    following: number;
    /** You follow this creator. */
    followed: boolean;
    /** This is you. */
    me: boolean;
}

export type PuzzleStatus = "pending" | "published" | "rejected";

export interface Verdict {
    valid: boolean;
    solutions: "none" | "one" | "many" | "unknown";
    errors?: string[];
}

export interface PuzzleSummary {
    id: string;
    title: string;
    author?: string;
    source?: string;
    difficulty?: string;
    tags: string[];
    variants: string[];
    /** Username of the owner, or null. */
    owner: string | null;
    createdAt: string;
    /** Mean stars (1 decimal) and how many gave them. 0 means no votes. */
    ratingCount: number;
    rating: number;
    /** Mean felt difficulty, 1 to 5. */
    difficultyCount: number;
    feltDifficulty: number;
}

export interface RatingSummary {
    ratingCount: number;
    rating: number;
    difficultyCount: number;
    feltDifficulty: number;
    /** Your own rating when signed in. 0 means not given. */
    mine: { stars: number; difficulty: number } | null;
}

/** Plain text from a stranger. Render it as text only. */
export interface Comment {
    id: number;
    author: string | null;
    text: string;
    createdAt: string;
    mine: boolean;
}

export interface CommentPage {
    items: Comment[];
    nextCursor: string;
}

export interface SolveStats {
    solves: number;
    medianSeconds: number | null;
}

export interface PublishResult {
    id: string;
    status: PuzzleStatus;
    /** Shown once, and only to a signed-out publisher. */
    deleteToken?: string;
}

export interface PuzzleResponse {
    id: string;
    status: PuzzleStatus;
    verdict?: Verdict | null;
    /** A PuzzleDefinition. Parse it with parsePuzzle: the server does not vouch for its shape. */
    puzzle?: unknown;
    summary?: PuzzleSummary;
    warnings?: "many_solutions"[];
    mine: boolean;
}

export interface PuzzlePage {
    items: PuzzleSummary[];
    nextCursor: string;
}

export interface HistoryEntry {
    puzzleId: string;
    /** Only for a published puzzle that still exists. */
    title: string | null;
    seconds: number | null;
    solvedAt: string | null;
    updatedAt: string;
}

export interface HistoryPage {
    items: HistoryEntry[];
    nextCursor: string;
}
