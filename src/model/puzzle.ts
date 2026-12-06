/** Published puzzles and their lists. The shapes follow contract/openapi.yaml. */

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

export interface PublishResult {
    id: string;
    status: PuzzleStatus;
    /** Shown once, and only to a signed-out publisher. */
    deleteToken?: string;
}
