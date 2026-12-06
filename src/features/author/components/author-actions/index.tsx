import { useState } from "react";

import Button from "@/components/ui/button/index.tsx";
import { PublishPanel } from "@/features/publish/index.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

import type { ExportTarget, ImportFormat } from "../../hooks/use_author_interop.ts";
import InteropMenu from "../interop-menu/index.tsx";

/** The buttons under the editor: check uniqueness, copy the share link, publish, and import or export.
 *  The publish panel opens below them. `parsed` is the puzzle when the text parses. */
export default function AuthorActions({
    canSolve,
    solving,
    onSolve,
    shareLink,
    onShare,
    parsed,
    onImport,
    onExport,
}: {
    canSolve: boolean;
    solving: boolean;
    onSolve: () => void;
    shareLink: string | undefined;
    onShare: () => void;
    parsed: PuzzleDefinition | undefined;
    onImport: (format: ImportFormat) => void;
    onExport: (target: ExportTarget) => void;
}) {
    const [publishOpen, setPublishOpen] = useState(false);
    return (
        <>
            <div className="author-actions">
                {canSolve && (
                    <Button variant="primary" onClick={onSolve} disabled={solving}>
                        {solving ? "Checking…" : "Check uniqueness"}
                    </Button>
                )}
                {shareLink && (
                    <Button size="sm" variant="ghost" onClick={onShare}>
                        Copy share link
                    </Button>
                )}
                {parsed && (
                    <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        aria-expanded={publishOpen}
                        onClick={() => setPublishOpen(!publishOpen)}
                    >
                        Publish…
                    </Button>
                )}
                <InteropMenu canExport={!!parsed} onImport={onImport} onExport={onExport} />
            </div>
            {publishOpen && parsed && <PublishPanel definition={parsed} />}
        </>
    );
}
