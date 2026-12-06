import { Link } from "react-router-dom";

import Button from "@/components/ui/button/index.tsx";
import type { PuzzleDefinition } from "@/runtime/puzzle.ts";

interface Props {
    puzzle: PuzzleDefinition;
    onRemove: (puzzle: PuzzleDefinition) => void;
}

/** One imported puzzle. The card looks like the other puzzle cards (the rules are in the CSS of `puzzles`). */
export default function ImportedCard({ puzzle: p, onRemove }: Props) {
    return (
        <li className="puzzle-card pc-imported pc-stretch">
            <Link to={`/i/${p.metadata.id}`} className="pc-title pc-link">
                {p.metadata.title}
            </Link>
            {p.metadata.author && <p className="pc-desc">by {p.metadata.author}</p>}
            <Button size="sm" onClick={() => onRemove(p)}>
                Remove
            </Button>
        </li>
    );
}
