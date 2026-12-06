import { useMemo } from "react";

import { useBrowse } from "@/features/puzzles/index.ts";

/** The published puzzles of one creator, newest first. */
export function useProfilePuzzles(name: string) {
    const query = useMemo(
        () => ({ tag: "", variant: "", difficulty: "", author: name, sort: "newest" as const, feed: false }),
        [name],
    );
    return useBrowse(query);
}
