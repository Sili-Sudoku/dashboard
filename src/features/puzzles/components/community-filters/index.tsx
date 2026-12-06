import { OverflowMenu } from "@/components/ui/overflow-menu/index.tsx";
import Button from "@/components/ui/button/index.tsx";
import { definitions } from "@/engine/definitions/index.ts";
import { NONE } from "../../hooks/use_community.ts";
import type { BrowseQuery } from "../../hooks/use_browse.ts";

import "./style.css";

const DIFFICULTIES = ["trivial", "easy", "medium", "hard", "expert"];
const VARIANTS = Object.keys(definitions).sort();

interface Props {
    query: BrowseQuery;
    filtered: boolean;
    tagText: string;
    onTagText: (text: string) => void;
    onChange: (query: BrowseQuery) => void;
}

/** The tag box, the menus for variant, difficulty and sort, and the button that clears the filters. */
export default function CommunityFilters({ query, filtered, tagText, onTagText, onChange }: Props) {
    return (
        <form
            className="puzzles-filters"
            onSubmit={(e) => {
                e.preventDefault();
                onChange({ ...query, tag: tagText.trim() });
            }}
        >
            <label className="puzzles-filter-tag">
                <span>Tag</span>
                <input value={tagText} maxLength={50} onChange={(e) => onTagText(e.target.value)} />
            </label>
            <Button size="sm" type="submit">
                Filter
            </Button>
            <OverflowMenu
                label="Filter by variant"
                text={query.variant ? `Variant: ${query.variant}` : "Variant"}
                flat
                align="start"
                items={[
                    { label: "Any variant", onSelect: () => onChange({ ...query, variant: "" }) },
                    ...VARIANTS.map((v) => ({ label: v, onSelect: () => onChange({ ...query, variant: v }) })),
                ]}
            />
            <OverflowMenu
                label="Filter by difficulty"
                text={query.difficulty ? `Difficulty: ${query.difficulty}` : "Difficulty"}
                flat
                align="start"
                items={[
                    { label: "Any difficulty", onSelect: () => onChange({ ...query, difficulty: "" }) },
                    ...DIFFICULTIES.map((d) => ({
                        label: d,
                        onSelect: () => onChange({ ...query, difficulty: d }),
                    })),
                ]}
            />
            <OverflowMenu
                label="Sort puzzles"
                text={query.sort === "top" ? "Top rated" : "Newest"}
                flat
                align="start"
                items={[
                    { label: "Newest", onSelect: () => onChange({ ...query, sort: "newest" }) },
                    { label: "Top rated", onSelect: () => onChange({ ...query, sort: "top" }) },
                ]}
            />
            {filtered && (
                <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={() => {
                        onChange({ ...NONE, sort: query.sort });
                        onTagText("");
                    }}
                >
                    Clear filters
                </Button>
            )}
        </form>
    );
}
