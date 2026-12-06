import { memo } from "react";

import type { CellShape } from "@/components/board/scene.ts";
import { cornerSlot } from "@/components/board/corner_slot.ts";
import { centerNoteFontFactor } from "@/components/board/board_math.ts";

const sameList = (a: readonly number[], b: readonly number[]): boolean =>
    a === b || (a.length === b.length && a.every((n, i) => n === b[i]));

/** A cell draws again only when something it shows changed. Each scene has new cell objects, so this compares fields. */
const sameCell = ({ c: a }: { c: CellShape }, { c: b }: { c: CellShape }): boolean =>
    a.x === b.x &&
    a.y === b.y &&
    a.size === b.size &&
    a.value === b.value &&
    a.given === b.given &&
    a.incorrect === b.incorrect &&
    a.flagged === b.flagged &&
    sameList(a.notes, b.notes) &&
    sameList(a.centerNotes, b.centerNotes) &&
    sameList(a.ruledOutNotes, b.ruledOutNotes);

/** The digit of one cell, or else its corner and centre notes. An empty cell draws nothing. */
const CellValue = memo(function CellValue({ c }: { c: CellShape }) {
    const cx = c.x + c.size / 2;
    const cy = c.y + c.size / 2;
    if (c.value !== null) {
        const slash = c.size * 0.22;
        return (
            <g>
                <text
                    className={`digit ${c.given ? "given" : "entered"} ${c.incorrect ? "incorrect" : ""}`}
                    x={cx}
                    y={cy}
                    fontSize={c.size * 0.62}
                    textAnchor="middle"
                    dominantBaseline="central"
                >
                    {c.value}
                </text>
                {c.incorrect && (
                    <line className="incorrect-slash" x1={cx - slash} y1={cy + slash} x2={cx + slash} y2={cy - slash} />
                )}
            </g>
        );
    }
    const centerText = c.centerNotes.join("");
    if (c.notes.length === 0 && centerText.length === 0) return null;
    return (
        <g>
            {c.notes.map((n, i) => {
                const { col, row } = cornerSlot(i);
                return (
                    <text
                        key={`n-${c.cell}-${n}`}
                        className={`note ${c.flagged || c.ruledOutNotes.includes(n) ? "note-flagged" : ""}`}
                        x={c.x + c.size * (0.22 + col * 0.28)}
                        y={c.y + c.size * (0.24 + row * 0.28)}
                        fontSize={c.size * 0.2}
                        textAnchor="middle"
                        dominantBaseline="central"
                    >
                        {n}
                    </text>
                );
            })}
            {centerText.length > 0 && (
                <text
                    className={`note-center ${c.flagged ? "note-flagged" : ""}`}
                    x={cx}
                    y={cy}
                    fontSize={c.size * centerNoteFontFactor(centerText.length)}
                    textAnchor="middle"
                    dominantBaseline="central"
                >
                    {c.centerNotes.map((n) => (
                        <tspan key={n} className={c.ruledOutNotes.includes(n) ? "note-flagged" : undefined}>
                            {n}
                        </tspan>
                    ))}
                </text>
            )}
        </g>
    );
}, sameCell);

/** The digits the player and the puzzle put in cells, or else the corner and centre notes. */
export default function ValuesLayer({ cells }: { cells: readonly CellShape[] }) {
    return (
        <g className="values" pointerEvents="none">
            {cells.map((c) => (
                <CellValue key={c.cell} c={c} />
            ))}
        </g>
    );
}
