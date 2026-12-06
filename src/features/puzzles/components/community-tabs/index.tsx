import Button from "@/components/ui/button/index.tsx";
import type { BrowseQuery } from "../../hooks/use_browse.ts";

import "./style.css";

interface Props {
    feed: boolean;
    query: BrowseQuery;
    onChange: (query: BrowseQuery) => void;
}

/** The tabs "Everyone" and "Following". Only a signed-in user sees them. */
export default function CommunityTabs({ feed, query, onChange }: Props) {
    return (
        <div className="puzzles-tabs" role="group" aria-label="Which puzzles">
            <Button
                type="button"
                size="sm"
                active={!feed}
                aria-pressed={!feed}
                onClick={() => onChange({ ...query, feed: false })}
            >
                Everyone
            </Button>
            <Button
                type="button"
                size="sm"
                active={feed}
                aria-pressed={feed}
                onClick={() => onChange({ ...query, feed: true })}
            >
                Following
            </Button>
        </div>
    );
}
