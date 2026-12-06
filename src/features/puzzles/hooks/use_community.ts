import { useState } from "react";

import { useAuth } from "@/hooks/auth.ts";
import { useBrowse, type BrowseQuery } from "./use_browse.ts";

export const NONE: BrowseQuery = { tag: "", variant: "", difficulty: "", author: "", sort: "newest" };

/** The filters of the community list, and the page that they select. */
export function useCommunity() {
    const { status } = useAuth();
    const [query, setQuery] = useState<BrowseQuery>(NONE);
    // The text in the tag box. It lives here, so it stays when the filters are hidden on the Following tab.
    const [tagText, setTagText] = useState("");
    // The Following tab is only for a signed-in user. Without one, the list is always the full list.
    const feed = Boolean(query.feed) && status === "signed-in";
    const fetched = useBrowse(feed ? { ...query, feed } : { ...query, feed: false });
    const loading = fetched.status === "loading";
    // While a new fetch runs, keep the last result on screen (dimmed). The page below does not jump.
    const browse = fetched.status === "loading" ? fetched.stale : fetched;
    const filtered = !feed && Boolean(query.tag || query.variant || query.difficulty || query.author);

    return {
        signedIn: status === "signed-in",
        query,
        setQuery,
        tagText,
        setTagText,
        feed,
        fetched,
        loading,
        browse,
        filtered,
    };
}

export type Community = ReturnType<typeof useCommunity>;
