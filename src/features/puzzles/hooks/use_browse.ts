import { useCallback, useEffect, useMemo, useState } from "react";

import { describeError, isOffline } from "@/services/fetch.ts";
import * as communityApi from "@/services/community.ts";
import * as puzzlesApi from "@/services/puzzles.ts";
import type { PuzzleSummary } from "@/model/puzzle.ts";

export interface BrowseQuery {
    tag: string;
    variant: string;
    difficulty: string;
    author: string;
    sort: "newest" | "top";
    /** Only the creators that you follow. Ignores the other fields. */
    feed?: boolean;
}

const fetchPage = (q: BrowseQuery, cursor: string, signal?: AbortSignal) =>
    q.feed
        ? communityApi.getFeed(cursor, PAGE, signal)
        : puzzlesApi.listPublished(
              {
                  tag: q.tag,
                  variant: q.variant,
                  difficulty: q.difficulty,
                  author: q.author,
                  sort: q.sort,
                  limit: PAGE,
                  cursor,
              },
              signal,
          );

export type Settled =
    | { status: "offline" }
    | { status: "error"; message: string }
    | { status: "ready"; items: PuzzleSummary[]; hasMore: boolean; loadingMore: boolean; loadMoreFailed: boolean };

/** "loading" keeps the last settled state in `stale`, so the page does not change height during a refetch. */
export type Browse = { status: "loading"; stale?: Settled } | Settled;

interface Page {
    key: string;
    round: number;
    items: PuzzleSummary[];
    next: string;
    error?: unknown;
}

const PAGE = 12;

/**
 * Pages of published puzzles. The API is optional: "offline" is a normal state, and the page shows the bundled
 * puzzles in either case. Setting state happens in promise callbacks, and "loading" is derived from the key.
 */
export function useBrowse(query: BrowseQuery): Browse & { retry: () => void; loadMore: () => void } {
    const key = JSON.stringify(query);
    const [page, setPage] = useState<Page>();
    const [round, setRound] = useState(0);
    const [more, setMore] = useState<{ key: string; busy: boolean; failed: boolean }>();

    useEffect(() => {
        const abort = new AbortController();
        fetchPage(query, "", abort.signal).then(
            (res) => setPage({ key, round, items: res.items, next: res.nextCursor }),
            (error: unknown) => {
                if (!abort.signal.aborted) setPage({ key, round, items: [], next: "", error });
            },
        );
        return () => abort.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` is covered by `key`
    }, [key, round]);

    const retry = useCallback(() => {
        setRound((n) => n + 1);
    }, []);

    const loadMore = useCallback(() => {
        if (!page || !page.next) return;
        const from = page;
        setMore({ key, busy: true, failed: false });
        fetchPage(query, from.next).then(
            (res) => {
                setPage({ key, round: from.round, items: [...from.items, ...res.items], next: res.nextCursor });
                setMore({ key, busy: false, failed: false });
            },
            () => setMore({ key, busy: false, failed: true }),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` is covered by `key`
    }, [page, key]);

    const state = useMemo<Browse>(() => {
        let settled: Settled | undefined;
        if (page?.error !== undefined && page) {
            settled = isOffline(page.error)
                ? { status: "offline" }
                : { status: "error", message: describeError(page.error) };
        } else if (page) {
            const m = more?.key === page.key ? more : undefined;
            settled = {
                status: "ready",
                items: page.items,
                hasMore: page.next !== "",
                loadingMore: m?.busy ?? false,
                loadMoreFailed: m?.failed ?? false,
            };
        }
        if (!page || page.key !== key || page.round !== round) return { status: "loading", stale: settled };
        return settled as Settled;
    }, [page, key, round, more]);

    return { ...state, retry, loadMore };
}
