import { useState } from "react";
import { Link } from "react-router-dom";

import ConfirmDialog from "@/app/confirm_dialog.tsx";
import { toast } from "@/app/toast.ts";
import ImportDialog from "@/features/author/import_dialog.tsx";
import type { PuzzleDefinition } from "@/runtime/puzzle.ts";

import { importSudokuPadLocal } from "./import_sudokupad.ts";
import { listImported, removeImported, saveImported } from "./library.ts";

/** The SudokuPad imports of this browser, and the way to add one. They are private to this device (see library.ts). */
export default function ImportedPuzzles() {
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

    return (
        <section className="puzzles-imported" aria-label="Your SudokuPad puzzles">
            <h2>Your SudokuPad puzzles</h2>
            <p>
                Import a puzzle from SudokuPad to solve it here. It stays in this browser: there is no link to share it,
                it cannot be published, and it is not sent to any server. The puzzle belongs to its setter.
            </p>
            <button className="btn" onClick={() => setImporting(true)}>
                Import from SudokuPad
            </button>
            {items.length > 0 && (
                <ul className="puzzles-list puzzles-imported-list">
                    {items.map((p) => (
                        <li key={p.metadata.id} className="puzzle-card pc-imported pc-stretch">
                            <Link to={`/i/${p.metadata.id}`} className="pc-title pc-link">
                                {p.metadata.title}
                            </Link>
                            {p.metadata.author && <p className="pc-desc">by {p.metadata.author}</p>}
                            <button className="btn btn-sm" onClick={() => setRemoving(p)}>
                                Remove
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {importing && (
                <ImportDialog
                    title="Import from SudokuPad"
                    placeholder="Paste a sudokupad.app link or the scl… puzzle data…"
                    value={draft}
                    onChange={setDraft}
                    onCancel={close}
                    onSubmit={submit}
                />
            )}
            {removing && (
                <ConfirmDialog
                    title="Remove this puzzle?"
                    confirmLabel="Remove"
                    onCancel={() => setRemoving(undefined)}
                    onConfirm={() => {
                        removeImported(removing.metadata.id);
                        setItems(listImported());
                        setRemoving(undefined);
                    }}
                >
                    <p>
                        “{removing.metadata.title}” and your progress on it are deleted from this browser. You can
                        import it again later.
                    </p>
                </ConfirmDialog>
            )}
        </section>
    );
}
