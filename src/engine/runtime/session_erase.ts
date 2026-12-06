/** The Erase action. It peels one layer off the selected cells. */

import type { CellId } from "@/engine/runtime/geometry.ts";
import { erasePenInCells } from "@/engine/runtime/pen.ts";
import type { SessionState } from "@/engine/runtime/session_state.ts";
import { emit, markDirty } from "@/engine/runtime/session_state.ts";
import { setOrDrop } from "@/engine/runtime/session_entry.ts";
import { pushPatch } from "@/engine/runtime/session_history.ts";
import { clearPen, setPen, targets } from "@/engine/runtime/session_pen.ts";

/** A layer of a cell that Erase can clear. */
type EraseLayer = "value" | "centerNotes" | "notes" | "colors" | "pen";
/** The order in which Erase goes down the layers, after the layer of the active mode. The pen layer is the last link. */
const ERASE_CHAIN: readonly EraseLayer[] = ["value", "centerNotes", "notes", "colors", "pen"];
/**
 * Peels one layer off the selected cells. It starts with the layer of the active `inputMode`
 * (value / corner / center / colour). If the selected cells have nothing there, it goes on down
 * the chain: value, centre notes, corner notes, colours, and last the pen. So repeated presses clear a cell
 * fully, and each press is one undo step. The pen goes only where it lies on the selected cells (see
 * `erasePenInCells`). In Pen mode, Erase still clears the whole pen layer, as the "Clear pen" button says. A selection of several cells peels the first layer that any
 * of them has, from all of them at once.
 */
export function erase(session: SessionState): void {
    if (session.inputMode === "pen") return clearPen(session);
    const first: EraseLayer =
        session.inputMode === "corner"
            ? "notes"
            : session.inputMode === "center"
              ? "centerNotes"
              : session.inputMode === "color"
                ? "colors"
                : "value";
    const chain: EraseLayer[] = [first, ...ERASE_CHAIN.filter((layer) => layer !== first)];
    for (const layer of chain) {
        if (eraseLayer(session, layer)) return;
    }
}

/** Clears one layer of the selected cells. It returns false (and changes nothing) if they have nothing in it. */
function eraseLayer(session: SessionState, layer: EraseLayer): boolean {
    if (layer === "pen") {
        // Only what lies on the selected cells. The rest of the pen drawing stays.
        const cells = (
            session.selection.size > 0 ? [...session.selection] : session.cursor ? [session.cursor] : []
        ).flatMap((id) => {
            const m = /^r(\d+)c(\d+)$/.exec(id);
            return m ? [{ row: Number(m[1]) - 1, col: Number(m[2]) - 1 }] : [];
        });
        const next = erasePenInCells(session.pen, cells);
        if (next === session.pen) return false;
        setPen(session, next);
        return true;
    }
    // Colours also go on givens. The other layers never touch them.
    const cells =
        layer === "colors"
            ? session.selection.size > 0
                ? [...session.selection]
                : session.cursor
                  ? [session.cursor]
                  : []
            : targets(session);
    const hasContent = (c: CellId) => {
        const s = session.board.get(c);
        if (!s) return false;
        return layer === "value" ? s.value !== null : s[layer].length > 0;
    };
    if (!cells.some(hasContent)) return false;

    pushPatch(session, cells);
    session.checkArmed = false;
    for (const cell of cells) {
        const current = session.board.get(cell);
        if (!current) continue;
        setOrDrop(session, cell, layer === "value" ? { ...current, value: null } : { ...current, [layer]: [] });
        if (layer === "value") session.incorrectCells.delete(cell);
    }
    if (layer === "value") markDirty(session, cells);
    emit(session);
    return true;
}
