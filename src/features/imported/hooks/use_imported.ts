import { useState } from "react";

import { toast } from "@/components/ui/toast/toast.ts";
import { listImported, removeImported, saveImported } from "@/services/imported_library.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

import { importSudokuPadLocal } from "../import_sudokupad.ts";

/** The imported puzzles of this browser, the import dialog, and the removal that waits for a confirm. */
export function useImported() {
    const [items, setItems] = useState<PuzzleDefinition[]>(listImported);
    const [importing, setImporting] = useState(false);
    const [draft, setDraft] = useState("");
    const [removing, setRemoving] = useState<PuzzleDefinition>();

    const close = () => {
        setImporting(false);
        setDraft("");
    };

    const submit = () => {
        const pasted = draft.trim();
        close();
        if (!pasted) return;
        void importSudokuPadLocal(pasted).then((result) => {
            const saved = result instanceof Error ? result : saveImported(result.puzzle);
            if (saved instanceof Error) {
                toast(`Import failed: ${saved.message}`, { kind: "error", key: "interop" });
                return;
            }
            setItems(listImported());
            const warnings = [...(result instanceof Error ? [] : result.warnings), ...(saved.note ? [saved.note] : [])];
            toast(
                warnings.length > 0
                    ? `Imported with ${warnings.length} warning(s):\n${warnings.join("\n")}`
                    : "Imported. It is kept on this device only.",
                warnings.length > 0 ? { key: "interop", duration: 12000 } : { kind: "success", key: "interop" },
            );
        });
    };

    const confirmRemove = () => {
        if (!removing) return;
        removeImported(removing.metadata.id);
        setItems(listImported());
        setRemoving(undefined);
    };

    return {
        items,
        importing,
        draft,
        removing,
        setDraft,
        open: () => setImporting(true),
        close,
        submit,
        askRemove: setRemoving,
        cancelRemove: () => setRemoving(undefined),
        confirmRemove,
    };
}
