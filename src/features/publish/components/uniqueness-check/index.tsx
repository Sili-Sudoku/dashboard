import type { SolveResult } from "@/engine/runtime/solver.ts";
import Button from "@/components/ui/button/index.tsx";

import "./style.css";

const CHECK_TEXT: Record<SolveResult["status"], string> = {
    unique: "Unique solution. Solvers can rely on it.",
    multiple: "More than one solution. You can still publish, but solvers may be unhappy.",
    none: "No solution. The givens conflict, so this cannot be published.",
    unknown: "The check timed out, so the number of solutions is not known. The server will check again.",
};

interface Props {
    busy: boolean;
    checking: boolean;
    check: SolveResult["status"] | undefined;
    onCheck: () => void;
}

/** The button that counts the solutions, and the result. */
export default function UniquenessCheck({ busy, checking, check, onCheck }: Props) {
    return (
        <div className="publish-check">
            <Button size="sm" type="button" disabled={busy} onClick={onCheck}>
                {checking ? "Checking…" : "Check uniqueness"}
            </Button>
            {check && (
                <p role="status" data-result={check}>
                    {CHECK_TEXT[check]}
                </p>
            )}
        </div>
    );
}
