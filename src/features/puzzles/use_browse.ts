import { useCallback, useEffect, useMemo, useState } from "react";

import * as api from "@/api/client.ts";
import type { PuzzleSummary } from "@/api/types.ts";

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
        ? api.getFeed(cursor, PAGE, signal)
        : api.listPublished(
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

export type Browse =
    | { status: "loading" }
    | { status: "offline" }
    | { status: "error"; message: string }
    | { status: "ready"; items: PuzzleSummary[]; hasMore: boolean; loadingMore: boolean; loadMoreFailed: boolean };

interface Page {
    key: string;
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
            (res) => setPage({ key, items: res.items, next: res.nextCursor }),
            (error: unknown) => {
                if (!abort.signal.aborted) setPage({ key, items: [], next: "", error });
            },
        );
        return () => abort.abort();
        // `query` is covered by `key`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, round]);

    const retry = useCallback(() => {
        setPage(undefined);
        setRound((n) => n + 1);
    }, []);

    const loadMore = useCallback(() => {
        if (!page || !page.next) return;
        const from = page;
        setMore({ key, busy: true, failed: false });
        fetchPage(query, from.next).then(
            (res) => {
                setPage({ key, items: [...from.items, ...res.items], next: res.nextCursor });
                setMore({ key, busy: false, failed: false });
            },
            () => setMore({ key, busy: false, failed: true }),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, key]);

    const state = useMemo<Browse>(() => {
        if (!page || page.key !== key) return { status: "loading" };
        if (page.error !== undefined) {
            return api.isOffline(page.error)
                ? { status: "offline" }
                : { status: "error", message: api.describeError(page.error) };
        }
        const m = more?.key === key ? more : undefined;
        return {
            status: "ready",
            items: page.items,
            hasMore: page.next !== "",
            loadingMore: m?.busy ?? false,
            loadMoreFailed: m?.failed ?? false,
        };
    }, [page, key, more]);

    return { ...state, retry, loadMore };
}
