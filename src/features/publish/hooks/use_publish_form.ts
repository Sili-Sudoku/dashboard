import { useState } from "react";

import { toast } from "@/components/ui/toast/toast.ts";
import { compilePuzzle } from "@/engine/runtime/compile.ts";
import { solve, type SolveResult } from "@/engine/runtime/solver.ts";
import { parseSourceUrl } from "@/engine/runtime/source_link.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";
import { definitions } from "@/engine/definitions/index.ts";

/**
 * The credit fields and the uniqueness check of the publish step.
 * The state lives in the panel, not in the form, so it stays when the user publishes another change.
 */
export function usePublishForm(definition: PuzzleDefinition) {
    const [author, setAuthor] = useState(definition.metadata.author ?? "");
    const [source, setSource] = useState(definition.metadata.source ?? "");
    const [checking, setChecking] = useState(false);
    const [check, setCheck] = useState<SolveResult["status"]>();

    const sourceBad = source.trim() !== "" && !parseSourceUrl(source.trim());

    /** The definition with the credit that the user typed. */
    const withCredit = (): PuzzleDefinition => ({
        ...definition,
        metadata: {
            ...definition.metadata,
            author: author.trim() || undefined,
            source: source.trim() || undefined,
        },
    });

    const runCheck = async () => {
        const compiled = compilePuzzle(definition, definitions);
        if (compiled instanceof Error) {
            toast(compiled.message, { kind: "error", key: "publish" });
            return;
        }
        setChecking(true);
        setCheck(undefined);
        const result = await solve(compiled);
        setChecking(false);
        setCheck(result.status);
    };

    return { author, setAuthor, source, setSource, sourceBad, checking, check, runCheck, withCredit };
}

export type PublishForm = ReturnType<typeof usePublishForm>;
