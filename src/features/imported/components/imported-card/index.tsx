import Button from "@/components/ui/button/index.tsx";
import PuzzleCard from "@/components/ui/puzzle-card/index.tsx";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

// After the card, so the rules of this variant come after the rules of the card.
import "../../style.css";

interface Props {
    puzzle: PuzzleDefinition;
    onRemove: (puzzle: PuzzleDefinition) => void;
}

/** One imported puzzle. The card looks like the other puzzle cards (the card rules are in `components/ui/puzzle-card`, the rules of this variant in `../../style.css`). */
export default function ImportedCard({ puzzle: p, onRemove }: Props) {
    return (
        <PuzzleCard as="li" className="pc-imported" to={`/i/${p.metadata.id}`} title={p.metadata.title}>
            {p.metadata.author && <p className="pc-desc">by {p.metadata.author}</p>}
            <Button size="sm" onClick={() => onRemove(p)}>
                Remove
            </Button>
        </PuzzleCard>
    );
}
