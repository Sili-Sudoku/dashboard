import { describeGeometry } from "@/engine/runtime/geometry.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { definitions } from "@/engine/definitions/index.ts";
import PuzzleCard from "@/components/ui/puzzle-card/index.tsx";

const uniqueSources = (constraints: readonly { source: string }[]): string[] => [
    ...new Set(constraints.map((c) => c.source)),
];

/** One bundled puzzle. The whole card is the link. */
export default function BundledCard({ puzzle: p }: { puzzle: PuzzleDefinition }) {
    const compiled = compilePuzzle(p, definitions);
    const sources = compiled instanceof Error ? [] : uniqueSources(compiled.constraints);
    return (
        <PuzzleCard whole to={`/p/${p.metadata.id}`} title={p.metadata.title}>
            <p className="pc-desc">{p.metadata.description}</p>
            <div className="pc-meta">
                <span>{describeGeometry(p.geometry)}</span>
                <span>{p.metadata.difficulty}</span>
            </div>
            <div className="pc-sources">
                {sources.map((s) => (
                    <span key={s} className="pc-chip">
                        {s}
                    </span>
                ))}
            </div>
        </PuzzleCard>
    );
}
