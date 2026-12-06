/** Ratings, comments, solve statistics, creator profiles, following and the feed. */
import type { Comment, CommentPage } from "@/model/comment.ts";
import type { Profile } from "@/model/profile.ts";
import type { PuzzlePage } from "@/model/puzzle.ts";
import type { RatingSummary, SolveStats } from "@/model/rating.ts";
import { request } from "@/services/fetch.ts";

const puzzlePath = (id: string, tail: string) => `/v1/puzzles/${encodeURIComponent(id)}/${tail}`;

export const getRatings = (id: string, signal?: AbortSignal): Promise<RatingSummary> =>
    request("GET", puzzlePath(id, "ratings"), { signal });

/** 0 means "not given". Both 0 removes the rating. */
export const putRating = (id: string, stars: number, difficulty: number): Promise<RatingSummary> =>
    request("PUT", puzzlePath(id, "ratings"), { body: { stars, difficulty } });

export const listComments = (id: string, cursor = "", signal?: AbortSignal): Promise<CommentPage> =>
    request("GET", `${puzzlePath(id, "comments")}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { signal });

export const postComment = (id: string, text: string): Promise<Comment> =>
    request("POST", puzzlePath(id, "comments"), { body: { text } });

export const deleteComment = (commentId: number): Promise<void> => request("DELETE", `/v1/comments/${commentId}`);

export const reportComment = (commentId: number): Promise<void> => request("POST", `/v1/comments/${commentId}/report`);

export const getSolveStats = (id: string, signal?: AbortSignal): Promise<SolveStats> =>
    request("GET", puzzlePath(id, "stats"), { signal });

export const getProfile = (name: string, signal?: AbortSignal): Promise<Profile> =>
    request("GET", `/v1/users/${encodeURIComponent(name)}`, { signal });

export const follow = (name: string): Promise<void> => request("POST", `/v1/users/${encodeURIComponent(name)}/follow`);

export const unfollow = (name: string): Promise<void> =>
    request("DELETE", `/v1/users/${encodeURIComponent(name)}/follow`);

/** Puzzles of the creators you follow. */
export const getFeed = (cursor = "", limit = 12, signal?: AbortSignal): Promise<PuzzlePage> =>
    request("GET", `/v1/me/feed?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal });
