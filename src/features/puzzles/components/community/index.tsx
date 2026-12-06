import { useCommunity } from "../../hooks/use_community.ts";
import CommunityFilters from "../community-filters";
import CommunityList from "../community-list";
import CommunityTabs from "../community-tabs";

/** Published puzzles from the API. Without the API this shows one quiet line, and the bundled puzzles below stay. */
export default function CommunityPuzzles() {
    const community = useCommunity();
    const { signedIn, feed, loading, query, setQuery, tagText, setTagText, filtered } = community;

    return (
        <section className="puzzles-community" aria-labelledby="community-heading" aria-busy={loading}>
            <h2 id="community-heading">From the community</h2>
            {signedIn && <CommunityTabs feed={feed} query={query} onChange={setQuery} />}
            {!feed && (
                <CommunityFilters
                    query={query}
                    filtered={filtered}
                    tagText={tagText}
                    onTagText={setTagText}
                    onChange={setQuery}
                />
            )}
            <CommunityList community={community} />
        </section>
    );
}
