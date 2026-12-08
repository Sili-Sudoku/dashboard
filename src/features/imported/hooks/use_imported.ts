import { useState } from "react";

import { toast } from "@/components/ui/toast/toast.ts";
import { listImported, removeImported, saveImported } from "@/services/imported_library.ts";
import type { PuzzleDefinition } from "@/engine/runtime/puzzle.ts";

import { groupWarnings } from "../group_warnings.ts";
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
            const failed = (error: Error) =>
                toast(`Import failed: ${error.message}`, { kind: "error", key: "interop" });
            if (result instanceof Error) return failed(result);
            const saved = saveImported(result.puzzle);
            if (saved instanceof Error) return failed(saved);
            setItems(listImported());
            const lines = groupWarnings([...result.warnings, ...(saved.note ? [saved.note] : [])]);
            const title = result.puzzle.metadata.title;
            toast(
                lines.length > 0
                    ? `Imported “${title}” with ${lines.length} ${lines.length === 1 ? "note" : "notes"}:\n${lines.join("\n")}`
                    : `Imported “${title}”. It is kept on this device only.`,
                lines.length > 0 ? { key: "interop", duration: 12000 } : { kind: "success", key: "interop" },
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
