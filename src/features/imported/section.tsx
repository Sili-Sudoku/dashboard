import ConfirmDialog from "@/components/ui/confirm-dialog/index.tsx";
import Button from "@/components/ui/button/index.tsx";

import ImportedCard from "./components/imported-card";
import "./style.css";
import ImportDialog from "./import_dialog.tsx";
import { useImported } from "./hooks/use_imported.ts";

/** The SudokuPad imports of this browser, and the way to add one. They are private to this device (see services/imported_library.ts). */
export default function ImportedPuzzles() {
    const imported = useImported();
    const { items, removing } = imported;

    return (
        <section className="puzzles-imported" aria-label="Your SudokuPad puzzles">
            <h2>Your SudokuPad puzzles</h2>
            <p>Stays in this browser. Not shared, published or sent to a server.</p>
            <Button onClick={imported.open}>Import from SudokuPad</Button>
            {items.length > 0 && (
                <ul className="puzzles-list puzzles-imported-list">
                    {items.map((p) => (
                        <ImportedCard key={p.metadata.id} puzzle={p} onRemove={imported.askRemove} />
                    ))}
                </ul>
            )}
            {imported.importing && (
                <ImportDialog
                    title="Import from SudokuPad"
                    placeholder="Paste a sudokupad.app link or the scl… puzzle data…"
                    value={imported.draft}
                    onChange={imported.setDraft}
                    onCancel={imported.close}
                    onSubmit={imported.submit}
                />
            )}
            {removing && (
                <ConfirmDialog
                    title="Remove this puzzle?"
                    confirmLabel="Remove"
                    onCancel={imported.cancelRemove}
                    onConfirm={imported.confirmRemove}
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
